import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import test from 'node:test';

const understandingSkills = ['architecture-modeling', 'engineering-documentation-generation'];

test('architecture and documentation routes follow selection without enlarging a closed override', async () => {
  const repo = resolve(import.meta.dirname, '..');
  const manifest = JSON.parse(readFileSync(resolve(repo, 'manifest.json'), 'utf8'));
  for (const skill of understandingSkills) {
    assert.equal(manifest.skill_planes[skill], 'execution');
    assert.deepEqual(
      Object.keys(manifest.skill_groups).filter((group) => manifest.skill_groups[group].includes(skill)),
      ['delivery_quality']
    );
  }
  const builders = [
    [(await import('./install-codex-adapter.mjs')).buildCodexProjectionPlan, '.agents'],
    [(await import('./install-claude-adapter.mjs')).buildClaudeProjectionPlan, '.claude'],
  ];
  const oldDaily = manifest.projection_packs.daily_delivery.skills.filter(
    (skill) => !understandingSkills.includes(skill)
  );
  for (const [build, surface] of builders) {
    for (const profileName of ['daily', 'organizational', 'full']) {
      const plan = build({ profileName });
      for (const skill of [...understandingSkills, 'code-visualization', 'spec-driven-development']) {
        const route = manifest.routing.default_routes.find(
          (entry) => entry.primary === skill && entry.signals.some((s) => /[ぁ-ん]/u.test(s))
        );
        assert.ok(
          route?.signals.some((s) => /^[A-Za-z]/u.test(s)),
          skill
        );
        const fixture = plan.routingFixtures.find((entry) => entry.id === route.id);
        assert.equal(fixture?.outcome, 'available', surface + ' ' + profileName + ' ' + skill);
        assert.equal(fixture.selected_route ?? fixture.selectedRoute, skill);
        assert.ok((plan.skills ?? plan.selectedSkills).includes(skill));
      }
      assert.ok(plan.requiredAssets.includes('schemas/architecture-model.schema.json'));
      for (const path of [
        'architecture-modeling/references/architecture-model.mjs',
        'engineering-documentation-generation/references/diagram-selection.md',
      ]) {
        assert.ok(
          plan.projectedManagedAssets.some((asset) => asset.path === surface + '/skills/' + path),
          path
        );
      }
    }
    for (const selected of [oldDaily, [...oldDaily, understandingSkills[1]]]) {
      const plan = build({ profileName: 'daily', skills: selected });
      assert.deepEqual(plan.selectedSkills ?? plan.skills, [...selected].sort());
      for (const skill of understandingSkills) {
        const fixture = plan.routingFixtures.find(
          (entry) => (entry.selected_route ?? entry.selectedRoute) === skill
        );
        assert.equal(fixture?.outcome, selected.includes(skill) ? 'available' : 'capability_missing');
        if (!selected.includes(skill)) {
          assert.deepEqual(fixture.required_skills ?? fixture.requiredSkills, []);
          assert.ok(!plan.routerReachableSkills.includes(skill));
          assert.ok(
            !plan.projectedManagedAssets.some((asset) => asset.path.startsWith(surface + '/skills/' + skill + '/'))
          );
        }
      }
    }
  }
});

test('an implicit refresh preserves pre-model selections, explicit pack expansion can be rolled back', (t) => {
  const repo = resolve(import.meta.dirname, '..');
  const manifest = JSON.parse(readFileSync(resolve(repo, 'manifest.json'), 'utf8'));
  const oldDaily = manifest.projection_packs.daily_delivery.skills
    .filter((skill) => !understandingSkills.includes(skill))
    .sort();
  const target = mkdtempSync(resolve(tmpdir(), 'ask-architecture-refresh-'));
  t.after(() => rmSync(target, { recursive: true, force: true }));
  const run = (installer, ...args) => {
    const result = spawnSync(
      process.execPath,
      ['scripts/install-' + installer + '.mjs', '--target', target, ...args],
      { cwd: repo, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }
    );
    assert.equal(result.status, 0, result.stderr || result.error?.message);
  };
  const state = (name) =>
    JSON.parse(readFileSync(resolve(target, '.agent-spectrum-kernel/' + name + 'install-state.json'), 'utf8'));
  const userDoc = resolve(target, 'docs/architecture/README.md');
  mkdirSync(dirname(userDoc), { recursive: true });
  writeFileSync(userDoc, 'Project notes\n');
  run('kernel', '--skills', oldDaily.join(','));
  run('kernel');
  assert.deepEqual(state('').selected_skills, oldDaily);
  for (const [name, surface] of [
    ['codex', '.agents'],
    ['claude', '.claude'],
  ]) {
    const installer = name + '-adapter';
    const read = () => state(name + '-');
    run(installer, '--profile', 'daily', '--skills', oldDaily.join(','));
    run(installer);
    assert.deepEqual(read().selected_skills, oldDaily);
    assert.equal(read().selected_profile, 'daily');
    run(installer, '--profile', 'daily');
    const expanded = read();
    for (const skill of understandingSkills) {
      assert.ok(expanded.selected_skills.includes(skill));
      assert.ok(readFileSync(resolve(target, surface, 'skills', skill, 'SKILL.md')).length);
    }
    assert.ok(expanded.required_assets.includes('schemas/architecture-model.schema.json'));
    // Exercise the projected module and its core-owned schema in an isolated example repository.
    const refs = resolve(target, surface, 'skills/architecture-modeling/references');
    const example = mkdtempSync(resolve(tmpdir(), 'ask-booking-'));
    t.after(() => rmSync(example, { recursive: true, force: true }));
    mkdirSync(resolve(example, 'src'));
    writeFileSync(resolve(example, 'src/action'), 'Each tab checks its own counter.');
    writeFileSync(resolve(example, 'requirements'), 'Do not overbook.');
    writeFileSync(
      resolve(example, 'spec.json'),
      JSON.stringify({ artifact_id: 'SEAT', revision: 2, items: [{ item_id: 'LAST' }] })
    );
    for (const args of [
      ['init', '-q'],
      ['add', '.'],
      ['commit', '-qm', 'Example'],
    ]) {
      const step = spawnSync(
        'git',
        ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...args],
        { cwd: example, encoding: 'utf8' }
      );
      assert.equal(step.status, 0, step.stderr);
    }
    const invoke = (cmd, file) =>
      spawnSync(process.execPath, [resolve(refs, 'architecture-model.mjs'), cmd, file, '--repo', example], {
        cwd: target,
        encoding: 'utf8',
      });
    const file = resolve(example, 'pilot.json');
    const result = invoke('bind', resolve(refs, 'last-seat.json'));
    assert.equal(result.status, 0, result.stderr);
    writeFileSync(file, result.stdout);
    const view = invoke('render', file);
    assert.equal(view.status, 0, view.stderr);
    assert.match(view.stdout, /unexpected-behavior/);
    run(installer, '--rollback');
    assert.deepEqual(read().selected_skills, oldDaily);
    for (const skill of understandingSkills) {
      assert.throws(() => readFileSync(resolve(target, surface, 'skills', skill, 'SKILL.md')), /ENOENT/);
    }
    assert.equal(readFileSync(userDoc, 'utf8'), 'Project notes\n');
  }
});
