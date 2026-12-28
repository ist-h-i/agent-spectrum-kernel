import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { planForPullRequest, selectSuites, changedFixtureIds } from '../.github/workflows/ci/plan.mjs';

const suites = matrix => new Set(matrix.map(job => job.suite));

test('a guide runs repository checks, a mixed PR also tests each affected consumer', () => {
  const guide = 'docs/usage-ja.md';
  assert.deepEqual(suites(selectSuites([guide])), new Set(['contracts']));
  const samples = selectSuites(['docs/ai/metrics/fixtures/stakeholder-readiness-events.jsonl']);
  assert.ok(suites(samples).has('repository'));
  const jobs = selectSuites([guide, 'scripts/ask-personal-evolution-cli.mjs', 'scripts/verification-scoped-reuse.mjs']);
  for (const suite of ['contracts', 'catalog', 'personal-cli', 'verification']) assert.ok(suites(jobs).has(suite), suite);
  assert.deepEqual(jobs.filter(job => job.suite === 'platform').map(job => job.os).sort(), ['macos-15', 'ubuntu-24.04']);
});

test('macOS follows process and filesystem changes, including a mixed PR', () => {
  const score = 'benchmarks/fixtures/checkpoint-b2/mn-build-option-update/task.md';
  const mac = paths => selectSuites(paths).filter(job => job.os === 'macos-15').map(job => job.suite);
  assert.ok(suites(selectSuites([score])).has('scoring'));
  assert.deepEqual(mac([score]), []);
  assert.ok(mac([score, 'scripts/ask-user-comparison.mjs']).includes('platform'));
  assert.ok(mac(['scripts/install-claude-adapter.mjs']).includes('core'));
  const execution = mac(['scripts/ask-benchmark-execution.mjs']);
  assert.ok(execution.includes('platform') && execution.includes('core'));
  assert.ok(mac(['scripts/ask-benchmark-stable-file.mjs']).includes('core'));
  assert.deepEqual(mac(['scripts/test-ask-user-comparison-logs.mjs']), []);
  assert.ok(mac(['scripts/ask-benchmark-atomic-publication.mjs']).includes('platform'));
  assert.ok(mac(['scripts/ask-personal-evolution-cli.mjs']).includes('platform'));
});

test('only a change confined to identifiable task inputs can narrow fixture verification', () => {
  const task = 'benchmarks/fixtures/checkpoint-b2/mn-build-option-update/';
  assert.deepEqual(changedFixtureIds([task + 'task.md', task + 'input-manifest.json']), ['mn-build-option-update']);
  assert.deepEqual(changedFixtureIds([task + 'task.md', 'scripts/ask-primary-fixture-recipe.mjs']), []);
});

test('shared scripts select both direct checks and consumers in the historical checkout', () => {
  const jobs = selectSuites(['scripts/review-rule-lifecycle.mjs']);
  assert.ok(suites(jobs).has('package'));
  assert.ok(jobs.length < selectSuites([]).length);
  const adapter = selectSuites(['scripts/install-claude-adapter.mjs']);
  assert.ok(suites(adapter).has('installation') && suites(adapter).has('core'));
});

test('a runner regression selects execution without the catalog and planning checks', () => {
  const jobs = selectSuites(['scripts/test-ask-benchmark-execution.mjs']);
  assert.deepEqual(suites(jobs), new Set(['contracts', 'execution']));
});

test('a test shared by the current scorer and the historical projection exercises both', () => {
  const jobs = selectSuites(['scripts/test-ask-benchmark-portfolio-score.mjs']);
  assert.ok(suites(jobs).has('evolution') && suites(jobs).has('core'));
});

test('an independent workflow test does not request the full matrix', () => {
  const jobs = selectSuites(['scripts/test-ask-benchmark-prompt-successor-workflow.mjs']);
  assert.deepEqual(suites(jobs), new Set(['contracts']));
});

test('Git selects both sides of a move from the tested merge, even after base advances', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'ask-ci-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=CI', '-c', 'user.email=ci@example.invalid',
    '-c', 'commit.gpgSign=false', ...args], { cwd, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  writeFileSync(join(cwd, 'package.json'), '{}');
  git('add', '.');
  git('commit', '-qm', 'base');
  git('switch', '-qc', 'topic');
  git('mv', 'package.json', 'README.md');
  git('commit', '-qm', 'move');
  const head = git('rev-parse', 'HEAD');
  git('switch', '-q', 'main');
  git('commit', '-qm', 'base moved', '--allow-empty');
  const base = git('rev-parse', 'HEAD');
  git('merge', '-q', '--no-edit', 'topic');
  const jobs = planForPullRequest({ base, head, cwd });
  assert.ok(suites(jobs).has('package') && suites(jobs).has('repository'));
  assert.ok(jobs.length < selectSuites([]).length);
  assert.deepEqual(planForPullRequest({ base: head, head: base, cwd }), selectSuites([]));
});

test('manual dispatch, CI, shared or unknown inputs require the entire matrix', () => {
  const all = planForPullRequest({});
  assert.ok(suites(all).has('core') && suites(all).has('fixtures') && suites(all).has('repository'));
  for (const path of ['.github/workflows/validate.yml', 'scripts/ask-shared.mjs', 'unclassified/data']) {
    assert.deepEqual(selectSuites(['README.md', path]), all);
  }
});
