import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import test from 'node:test';

const understandingSkills = ['architecture-modeling', 'engineering-documentation-generation', 'traceability-visualization'];

test('implicit updates retain an older daily projection pack in both adapters', async () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url)));
  const daily = manifest.projection_packs.daily_delivery.skills;
  for (const adapter of ['codex', 'claude']) {
    const { setupProjection } = await import('./install-' + adapter + '-adapter.mjs');
    for (const omitted of [understandingSkills, ['traceability-visualization']]) {
      const previous = daily.filter((id) => !omitted.includes(id)).sort();
      const state = { install_status: 'installed', selected_profile: 'daily', selection_mode: 'projection_pack', selected_skills: [...previous] };
      const plan = setupProjection('daily', state, true);
      assert.deepEqual(plan.selectedSkills ?? plan.skills, previous, adapter);
      const route = plan.routingFixtures.find(({ id }) => id === 'traceability_visualization');
      assert.equal(route?.outcome, 'capability_missing');
      assert.equal(route.recommended_profile ?? route.recommendedProfile, 'daily');
    }
  }
});

test('architecture, documentation and traceability routes follow selection without enlarging a closed override', async () => {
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
      assert.ok(plan.requiredAssets.includes('scripts/semantic-id.mjs'));
      for (const path of [
        'architecture-modeling/references/architecture-model.mjs',
        'engineering-documentation-generation/references/diagram-selection.md',
        'traceability-visualization/references/traceability.mjs',
        'traceability-visualization/references/product-evidence.md',
        'traceability-visualization/references/decision-impact.mjs',
        'traceability-visualization/references/decision-evaluation.mjs',
        'traceability-visualization/references/decision-view.css',
        'traceability-visualization/references/decision-view.js',
      ]) {
        assert.ok(
          plan.projectedManagedAssets.some((asset) => asset.path === surface + '/skills/' + path),
          path
        );
      }
    }
    for (const only of ['architecture-modeling', 'traceability-visualization']) {
      const plan = build({ profileName: 'daily', skills: [...oldDaily, only] });
      assert.ok(plan.requiredAssets.includes('scripts/semantic-id.mjs'));
      assert.deepEqual(plan.selectedSkills ?? plan.skills, [...oldDaily, only].sort());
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
      JSON.stringify({ artifact_id: 'reservation__last-seat--specification', revision: 2, items: [{ item_id: 'no-overbooking', status: 'accepted' }] })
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
    const trace = resolve(target, surface, 'skills/traceability-visualization/references');
    mkdirSync(resolve(example,'.ask/models'),{recursive:true});
    writeFileSync(resolve(example,'.ask/models/profile.json'),JSON.stringify({
      projects:[{namespace:'tickets',root:'../..',inputs:['src'],models:['pilot.json'],records:['ticket.json']}],
    }));
    writeFileSync(resolve(example,'ticket.json'),JSON.stringify({kind:'specification',revision:2,status:'accepted',
      artifact_id:'reservation__last-seat--specification',item_id:'no-overbooking'}));
    const refresh = spawnSync(process.execPath,[resolve(trace,'traceability.mjs'),'--sync-graph'],{cwd:example,encoding:'utf8'});
    assert.equal(refresh.status,0,refresh.stderr);
    const graph = JSON.parse(readFileSync(resolve(example,'.ask/cache/model-graph.json')));
    for (const via of ['claim','parent','from','to','spec','source'])
      assert.ok(graph.edges.some(e=>e.via===via),via);
    assert.ok(graph.nodes.some(n=>n.ref.artifact_id==='reservation__arbitration--container' && n.state==='unknown'));
    assert.ok(!graph.edges.some(e=>e.from.artifact_id==='reservation__arbitration--container'&&e.via==='spec'));
    const report = spawnSync(process.execPath, [
      resolve(trace, 'traceability.mjs'), resolve(trace, 'example/projects.json'), '--format', 'html',
    ], { cwd: example, encoding: 'utf8' });
    assert.equal(report.status, 0, report.stderr);
    assert.match(report.stdout, /<!doctype html>/i);
    for (const title of ['金額の算出は注文APIに集約する', '表示のモジュールは料金計算に依存しない', '金額計算の公開入口を一つに限定する']) {
      assert.ok(report.stdout.includes(title), surface + ' ' + title);
    }
    const request = resolve(example,'query.json');
    writeFileSync(request, JSON.stringify({operation:'implementation',view:'vocabulary',namespace:'web'}));
    const terms = spawnSync(process.execPath, [
      resolve(trace,'traceability.mjs'),resolve(trace,'example/projects.json'),'--context',request,
    ], {cwd:example,encoding:'utf8'});
    assert.equal(terms.status,0,terms.stderr);
    assert.equal(JSON.parse(terms.stdout).entries[0].query.subject,'price-calculation');
    writeFileSync(request, JSON.stringify({operation:'implementation',namespace:'web',path:'order.mjs',symbol:'display'}));
    const context = spawnSync(process.execPath, [
      resolve(trace,'traceability.mjs'),resolve(trace,'example/projects.json'),'--context',request,
    ], {cwd:example,encoding:'utf8'});
    assert.equal(context.status,0,context.stderr);
    assert.ok(JSON.parse(context.stdout).entries.some(e => e.classification === 'required' && e.ref.namespace === 'web'));
    const resumed = spawnSync(process.execPath, [
      resolve(trace,'traceability.mjs'),resolve(trace,'example/projects.json'),
      '--topics',resolve(trace,'example/topics'),'--context',resolve(trace,'example/topic-design.json'),
      '--as-of','2026-12-16',
    ],{cwd:example,encoding:'utf8'});
    assert.equal(resumed.status,0,resumed.stderr);
    assert.deepEqual(JSON.parse(resumed.stdout).entries.map(e=>[e.topic_id,e.classification]),[['draft-input','investigate']]);
    const observed = spawnSync(process.execPath, [
      resolve(trace,'decision-impact.mjs'), resolve(trace,'example/projects.json'),
      '--change',resolve(trace,'example/decisions/change-business.json'),
      '--observations',resolve(trace,'example/decisions/observations.json'),
    ],{cwd:example,encoding:'utf8'});
    assert.equal(observed.status,0,observed.stderr);
    assert.equal(JSON.parse(observed.stdout).effects[0].finding,'repair');
    const decision = spawnSync(process.execPath, [
      resolve(trace, 'decision-impact.mjs'), resolve(trace, 'example/projects.json'),
      '--explain', resolve(trace, 'example/decisions/ref.json'), '--as-of', '2026-12-16',
    ], { cwd: example, encoding: 'utf8' });
    assert.equal(decision.status, 0, decision.stderr);
    assert.ok(JSON.parse(decision.stdout).impact.entries.some(e => e.subject.artifact_id === 'order__confirmed-total--requirement'));
    const compare = spawnSync(process.execPath, [
      resolve(trace, 'decision-impact.mjs'), resolve(trace, 'example/projects.json'),
      '--annotations', resolve(trace, 'example/decisions/annotations.json'),
      ...['design','api','business','helper'].flatMap(id => ['--change',resolve(trace, 'example/decisions/change-'+id+'.json')]),
      '--format', 'html',
    ], { cwd: example, encoding:'utf8' });
    assert.equal(compare.status, 0, compare.stderr);
    const cases = JSON.parse(compare.stdout.match(/<script id="data" type="application\/json">(.+?)<\/script>/u)[1]).decisions;
    assert.deepEqual(cases.map(c => c.rows[0].action), ['改訂','改訂','改訂','維持']);
    assert.ok(cases[2].rows[0].details.some(([name,v]) => name === '次の判断' && v.includes('商品責任者')));
    assert.ok(cases[0].rows.some(r => r.id.includes('web') && r.action === '再検討'));
    assert.ok(cases[0].rows.some(r => r.id.includes('api / architecture') && r.action === '要確認'));
    run(installer, '--rollback');
    assert.deepEqual(read().selected_skills, oldDaily);
    for (const skill of understandingSkills) {
      assert.throws(() => readFileSync(resolve(target, surface, 'skills', skill, 'SKILL.md')), /ENOENT/);
    }
    assert.equal(readFileSync(userDoc, 'utf8'), 'Project notes\n');
  }
});

test('requesting an expanded profile preserves disabled runtime surfaces and setup replays an implicit refresh', async (t) => {
  const { createAdoptionPlan, verifySavedPlan } = await import('./ask-setup.mjs');
  const { applyAdoptionPlan } = await import('./ask-setup-apply.mjs');
  const { validateJsonSchema } = await import('./json-schema-validation.mjs');
  const root = resolve(import.meta.dirname, '..');
  const manifest = JSON.parse(readFileSync(resolve(root, 'manifest.json'), 'utf8'));
  const additions = [...understandingSkills, 'ask-japanese-writing', 'ask-ui-build', 'ask-ui-review'].sort();
  const old = manifest.projection_packs.daily_delivery.skills.filter(skill => !additions.includes(skill)).sort();
  for (const [name, adapter, suppressed] of [
    ['claude', 'claude-code', ['--skip-runtime']],
    ['codex', 'codex', ['--skip-prompts', '--skip-command']],
  ]) {
    const target = mkdtempSync(resolve(tmpdir(), 'ask-setup-retain-'));
    t.after(() => rmSync(target, { recursive: true, force: true }));
    const run = (installer, ...args) => {
      const result = spawnSync(process.execPath, ['scripts/install-' + installer + '.mjs', '--target', target, ...args],
        { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
      assert.equal(result.status, 0, result.stderr);
    };
    const read = () => JSON.parse(readFileSync(resolve(target, '.agent-spectrum-kernel/' + name + '-install-state.json'), 'utf8'));
    const verifySettings = () => {
      const state = read();
      assert.deepEqual(state.selected_runtime_scripts, []);
      if (name === 'claude') {
        assert.throws(() => readFileSync(resolve(target, '.claude/settings.json')), /ENOENT/);
      } else {
        assert.deepEqual(state.selected_prompts, []);
        assert.deepEqual(state.selected_commands, []);
      }
    };
    // The core and adapter can have independent inventories and disabled surfaces.
    const coreSkills = name === 'codex' ? ['operating-mode-router'] : old;
    const coreState = () => JSON.parse(readFileSync(resolve(target, '.agent-spectrum-kernel/install-state.json'), 'utf8'));
    run('kernel', '--skills', coreSkills.join(','), '--skip-custom-instructions');
    run(name + '-adapter', '--profile', 'daily', '--skills', old.join(','), ...suppressed);
    verifySettings();
    const refresh = await createAdoptionPlan({ target, adapter });
    assert.deepEqual(refresh.application.selected_skills, old);
    assert.deepEqual(refresh.recommendation.basis.profile_difference, {
      would_select: additions, would_deselect: [],
    });
    const schemaPath = resolve(root, 'schemas/adoption-plan.schema.json');
    assert.deepEqual(validateJsonSchema(refresh, { schemaPath }), []);
    const invalid = structuredClone(refresh);
    invalid.recommendation.basis.profile_difference.apply = true;
    assert.ok(validateJsonSchema(invalid, { schemaPath }).length);
    assert.ok(!refresh.operations.some(op => op.path === 'CUSTOM_INSTRUCTIONS.md' && op.action === 'create'));
    assert.equal((await verifySavedPlan(refresh, { target })).valid, true);
    const applied = await applyAdoptionPlan(refresh, { target, authorized: true });
    assert.ok(['applied', 'already_applied'].includes(applied.status), applied.reason);
    assert.deepEqual(read().selected_skills, old);
    verifySettings();
    assert.deepEqual(coreState().selected_skills, coreSkills);
    assert.throws(() => readFileSync(resolve(target, 'CUSTOM_INSTRUCTIONS.md')), /ENOENT/);
    const expanded = await createAdoptionPlan({ target, adapter, profile: 'daily' });
    assert.equal(expanded.recommendation.basis.profile_difference, undefined);
    assert.deepEqual(expanded.application.selected_skills, [...manifest.projection_packs.daily_delivery.skills].sort());
    assert.ok(!expanded.operations.some(op => op.path === '.claude/settings.json' || op.path.startsWith('.agents/prompts/')));
    const result = await applyAdoptionPlan(expanded, { target, authorized: true });
    assert.equal(result.status, 'applied', result.reason);
    assert.deepEqual(coreState().selected_skills, expanded.application.selected_skills);
    assert.throws(() => readFileSync(resolve(target, 'CUSTOM_INSTRUCTIONS.md')), /ENOENT/);
    verifySettings();
    run(name + '-adapter', '--profile', 'daily', '--skills', old.join(','));
    assert.deepEqual(read().selected_skills, old);
    verifySettings();
  }
});

test('experiment routes are optional and follow the actual selection on both adapters', async () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url)));
  const routes = {
    problem_framing: 'requirement-grill', prototype_comparison: 'grill-design',
    model_or_runtime_check: 'test-first-verification', measured_iteration: 'doubt-driven-development',
  };
  for (const build of [(await import('./install-codex-adapter.mjs')).buildCodexProjectionPlan,
    (await import('./install-claude-adapter.mjs')).buildClaudeProjectionPlan]) {
    const review = build({ profileName: 'review' });
    const skills = [...new Set([...(review.skills ?? review.selectedSkills), 'skill-router'])];
    for (const profileName of ['review','daily','organizational']) {
      const plan = build(profileName === 'review' ? { profileName, skills } : { profileName });
      const selected = plan.skills ?? plan.selectedSkills;
      for (const [id, skill] of Object.entries(routes)) {
        const route = manifest.routing.default_routes.find(r => r.id === id);
        assert.equal(route?.primary, skill);
        assert.ok(route.signals.some(s => /[ぁ-ん]/u.test(s)));
        assert.ok(selected.includes('skill-router'));
        if (profileName === 'review') assert.equal(selected.includes(skill), skill === 'test-first-verification');
        const fixture = plan.routingFixtures.find(r => r.id === id);
        assert.equal(fixture?.outcome, selected.includes(skill) ? 'available' : 'capability_missing', id);
        if (!selected.includes(skill)) {
          assert.deepEqual(fixture.requiredSkills ?? fixture.required_skills, []);
          // The missing technique is in daily, but a review installation also
          // has review knowledge that a strict daily refresh would drop.
          assert.ok(manifest.projection_packs.daily_delivery.skills.includes(skill));
          assert.equal(fixture.recommendedProfile ?? fixture.recommended_profile, 'organizational');
          const upgrade = manifest.projection_packs.organizational_intelligence.skills;
          assert.ok([...selected, skill].every(id => upgrade.includes(id)));
        }
      }
      if (profileName === 'daily') {
        assert.ok(!selected.includes('skill-effectiveness-evaluation'));
        assert.ok(!selected.includes('review-finding-compiler'));
      }
    }
  }
});
