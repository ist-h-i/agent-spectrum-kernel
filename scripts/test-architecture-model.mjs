import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, renameSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  bind,
  inspect,
  markdown,
  projectGuide,
  compare,
  differences,
  validate,
} from '../skills/architecture-modeling/references/architecture-model.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'ask-model-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      'git',
      [
        '-C',
        root,
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.invalid',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { stdio: 'pipe' }
    );
  const write = (path, value) => writeFileSync(join(root, path), value);
  git('init', '-q');
  mkdirSync(join(root, 'src'));
  write('src/action', 'local count per tab\n');
  write(
    'spec.json',
    JSON.stringify({ artifact_id: 'reservation__last-seat--specification', revision: 2, items: [{ item_id: 'no-overbooking', status: 'accepted' }] })
  );
  write('requirements', 'Do not overbook.');
  git('add', '.');
  git('commit', '-qm', 'initial');
  const draft = JSON.parse(
    readFileSync(new URL('../skills/architecture-modeling/references/last-seat.json', import.meta.url))
  );
  const model = bind(draft, root);
  return { root, git, write, draft, model };
}

test('compare the same last seat, never infer acceptance or execution from static sources', (t) => {
  const { root, model } = fixture(t);
  const result = inspect(model, root);
  assert.ok(result.every((s) => s.state === 'current'));
  assert.deepEqual(differences(model, model.comparisons[0]), ['unexpected-behavior', 'missing-verification']);
  const view = markdown(model, result);
  for (const term of [
    'last-seat--specification@2#no-overbooking',
    'src/action',
    'missing-verification',
    'unexpected-behavior',
    'proposed',
    'Do not overbook',
  ])
    assert.ok(view.includes(term), term);
  assert.equal(markdown(model, result), view);
  const updated = structuredClone(model);
  updated.claims.find((x) => x.id === 'reservation__tab-local-check--claim').outcome = 'one';
  assert.deepEqual(differences(updated, updated.comparisons[0]), ['missing-verification']);
  assert.deepEqual(compare(model, updated).claims.changed, ['reservation__tab-local-check--claim']);
  assert.throws(
    () => projectGuide(model, { mode: 'catch-up', revision: '0'.repeat(40), flows: [] }),
    /revision/
  );
});

// @trace {"kind":"specification","artifact_id":"architecture__scope--specification","observed_revision":1,"item_id":"scope","check_kind":"integration"}
test('bounded refresh sees added, moved, removed and dirty inputs and preserves independent claims', (t) => {
  const { root, git, write, model } = fixture(t);
  const states = () => Object.fromEntries(inspect(model, root).map((s) => [s.id, s.state]));
  write('notes', 'unrelated');
  git('add', 'notes');
  git('commit', '-qm', 'elsewhere');
  assert.deepEqual(states(), { 'reservation__capacity--scope': 'current', 'reservation__runtime--scope': 'current' });
  write('src/new', 'new');
  assert.deepEqual(states(), { 'reservation__capacity--scope': 'current', 'reservation__runtime--scope': 'stale' });
  assert.throws(() => bind(model, root), /stale/);
  const next = structuredClone(model);
  delete next.scopes.find((s) => s.id === 'reservation__runtime--scope').snapshot;
  const dirty = bind(next, root);
  assert.equal(dirty.scopes.find((s) => s.id === 'reservation__runtime--scope').snapshot.mode, 'worktree');
  assert.deepEqual(
    dirty.scopes.find((s) => s.id === 'reservation__capacity--scope'),
    model.scopes.find((s) => s.id === 'reservation__capacity--scope')
  );
  assert.match(markdown(dirty, inspect(dirty, root)), /worktree/);
  assert.throws(
    () => projectGuide(dirty, { mode: 'catch-up', revision: dirty.scopes[0].snapshot.commit }),
    /worktree/
  );
  rmSync(join(root, 'src/new'));
  write('src/action', 'changed');
  assert.equal(states()['reservation__runtime--scope'], 'stale');
  renameSync(join(root, 'src/action'), join(root, 'src/moved'));
  assert.equal(states()['reservation__runtime--scope'], 'stale');
  rmSync(join(root, 'src/moved'));
  assert.equal(states()['reservation__runtime--scope'], 'stale');
  write('src/action', 'local count per tab\n');
  write('spec.json', '{}');
  assert.equal(states()['reservation__capacity--scope'], 'stale');
  assert.equal(inspect(model, root, { path: 'notes' })[0].state, 'out-of-scope');
});

test('reject wrong origins, false provenance, broken authority and conflicting structure', (t) => {
  const { draft, root, model } = fixture(t);
  const other = fixture(t);
  assert.throws(() => inspect(model, other.root), /repository/);
  for (const change of [
    (d) => d.elements.push({ ...d.elements[0], name: 'conflicting' }),
    (d) => (d.relationships[0].to = 'missing'),
    (d) => (d.elements[0].parent = d.elements[0].id),
    (d) => (d.claims[0].sources[0].line = 500),
    (d) => (d.claims[0].sources[0].spec_ref.observed_revision = 1),
    (d) => (d.scopes[0].include = ['../outside']),
    (d) => (d.claims[0].sources[0].path = 'src/action'),
    (d) => (d.comparisons[0].execution = 'reservation__tab-local-check--claim'),
    (d) => (d.claims.find((c) => c.kind === 'proposed').status = 'Verified'),
    (d) => (d.claims[0].sources = []),
    (d) => (d.claims[0].status = 'approved'),
  ]) {
    const d = structuredClone(draft);
    change(d);
    assert.throws(() => bind(d, root), String(change));
  }
  for (const change of [
    (d) => (d.scopes[0].snapshot.tree = '0'.repeat(40)),
    (d) => (d.profile = 'new'),
    (d) => (d.scopes[0].snapshot.files[0].sha256 = '0'.repeat(64)),
  ]) {
    const d = structuredClone(model);
    change(d);
    assert.ok(inspect(d, root).some((s) => s.state !== 'current'));
  }
  symlinkSync(join(root, 'requirements'), join(root, 'src/link'));
  assert.throws(() => bind(draft, root), /regular|symlink/);
});

test('source boundaries and gap classifications survive partial or unavailable evidence', (t) => {
  const { root, draft, model, write } = fixture(t);
  const row = model.comparisons[0];
  assert.deepEqual(differences(model, { ...row, actual: undefined, gap: 'missing-implementation' }), [
    'missing-implementation',
    'missing-verification',
  ]);
  assert.ok(differences(model, { ...row, intended: undefined }).includes('unresolved-authority'));
  assert.ok(differences(model, { ...row, gap: 'outdated-model-or-doc' }).includes('outdated-model-or-doc'));
  assert.equal(inspect(model, root, { path: 'src/missing' })[0].state, 'out-of-scope');
  assert.throws(() => inspect(model, root, { path: 'src/.env' }), /sensitive/);
  const proposedEdge = structuredClone(draft);
  proposedEdge.relationships[2].claim = 'reservation__tab-local-check--claim';
  assert.throws(() => bind(proposedEdge, root), /proposed structure/);
  write('src/.env', 'example');
  assert.throws(() => bind(draft, root), /sensitive/);
  draft.scopes[1].exclude = [{ path: 'src/.env', reason: 'Local configuration outside this sample' }];
  const clean = bind(draft, root);
  assert.ok(!JSON.stringify(clean.scopes[1].snapshot).includes('.env'));
  const updated = structuredClone(clean);
  updated.scopes[0].snapshot.generated_at = '2025-01-01T00:00:00Z';
  updated.unknowns.push('Not yet checked');
  assert.deepEqual(compare(clean, updated).metadata, ['unknowns']);
  assert.deepEqual(compare(clean, updated).scopes.changed, []);
  updated.scopes[1].snapshot.generator = 'previous';
  const state = inspect(updated, root);
  assert.equal(state.find((s) => s.id === 'reservation__runtime--scope').state, 'stale');
  assert.match(markdown(updated, state), /Recheck sources/);
});

test('model and sources stay independent from previously generated views', (t) => {
  const { root, write, draft } = fixture(t);
  draft.scopes[1].exclude = [{ path: 'src/views', reason: 'Owned generated output' }];
  const model = bind(draft, root);
  mkdirSync(join(root, 'src/views'));
  write('src/views/diagram.md', markdown(model, inspect(model, root)));
  assert.ok(inspect(model, root).every((s) => s.state === 'current'));
  const copy = structuredClone(draft);
  copy.claims.push({
    id: 'reservation__booking--claim-observation',
    kind: 'observed-execution',
    authority: 'runner',
    scope: 'reservation__runtime--scope',
    status: 'Verified',
    summary: 'One request accepted',
    sources: [{ role: 'test', path: 'src/action', line: 1 }],
  });
  assert.throws(() => bind(copy, root), /primary source/);
});

test('a proposal cannot contain an actual component, even through an otherwise current path', (t) => {
  const { draft, root } = fixture(t);
  draft.elements.find((e) => e.id === 'reservation__local-counter--component').parent = 'reservation__arbitration--container';
  assert.throws(() => bind(draft, root), /proposed parent/);
});

test('deployment needs a named environment and separates configuration from observed placement', (t) => {
  const { root, draft, write } = fixture(t);
  const edge = { id: 'reservation__browser--relationship-deploy', from: 'reservation__booking--system', to: 'reservation__browser--container', kind: 'deployment', meaning: 'Place the UI', claim: 'reservation__tab-local-check--claim' };
  draft.relationships.push(edge);
  assert.throws(() => bind(draft, root), /deployment environment/);
  const scenario = { id: 'reservation__deployment--scenario', title: 'Publish UI', input: 'Build', path: ['reservation__browser--relationship-deploy'], result: 'UI placement', claim: 'reservation__tab-local-check--claim' };
  draft.scenarios.push(scenario);
  assert.throws(() => bind(draft, root), /deployment environment/);
  scenario.environment = 'staging';
  assert.throws(() => bind(draft, root), /deployment evidence/);
  write('src/placement', 'UI assigned to staging');
  const claim = { id: 'reservation__deployment--claim', scope: 'reservation__runtime--scope', kind: 'actual', status: 'Verified', authority: 'Deployment manifest',
    summary: 'UI assigned to staging', sources: [{ role: 'config', path: 'src/placement', line: 1 }] };
  draft.claims.push(claim);
  edge.claim = scenario.claim = claim.id;
  const view = () => {
    const model = bind(draft, root);
    return markdown(model, inspect(model, root));
  };
  const configured = view();
  assert.doesNotMatch(configured.split('## Deployment')[0], /Place the UI/);
  assert.match(configured, /## Deployment[\s\S]*staging.*Place the UI.*actual · Verified/);
  write('src/run', 'UI observed in staging');
  claim.kind = 'observed-execution';
  claim.sources = [{ role: 'execution', path: 'src/run', line: 1 }];
  assert.match(view(), /staging.*Place the UI.*observed-execution · Verified/);
  const proposal = { ...scenario, id: 'reservation__browser--scenario-publish', environment: 'production', claim: 'reservation__atomic-reservation--claim' };
  draft.scenarios.push(proposal);
  assert.throws(view, /different environments/);
  const production = { ...edge, id: 'reservation__browser--relationship-serve' };
  draft.relationships.push(production);
  proposal.path = [production.id];
  assert.throws(view, /different environments/);
  production.claim = 'reservation__atomic-reservation--claim';
  const separate = view();
  assert.match(separate, /production.*Place the UI.*proposed · Hypothesis/);
  assert.doesNotMatch(separate, /production.*observed-execution/);

  write('src/production', 'Production manifest');
  draft.claims.push({
    id: 'reservation__publication--claim', scope: 'reservation__runtime--scope', kind: 'actual', status: 'Verified',
    authority: 'Production manifest', summary: 'Configured for production',
    sources: [{ role: 'config', path: 'src/production', line: 1 }],
  });
  production.claim = 'reservation__publication--claim';
  proposal.claim = claim.id;
  assert.throws(view, /different environments/);
  proposal.claim = production.claim;
  const comparison = { id: 'reservation__publication--comparison', scenario: proposal.id, actual: production.claim,
    execution: claim.id, owner: 'Operator', next: 'Observe production.' };
  draft.comparisons.push(comparison);
  assert.throws(view, /different environments/);
  assert.throws(() => differences(draft, comparison), /different environments/);
  delete comparison.execution;
  assert.ok(differences(draft, comparison).includes('missing-verification'));
  assert.match(view(), /production · Build[\s\S]*missing-verification/);
});

test('diff reports a changed reading order even if the scenarios are unchanged', (t) => {
  const { model } = fixture(t);
  const reordered = structuredClone(model);
  reordered.scenarios.reverse();
  assert.deepEqual(compare(model, reordered).metadata, ['scenarios.order']);
});

test('the six C4 tables require their own semantic kinds and a locally named spec item', (t) => {
  const { draft } = fixture(t);
  const wrong = 'reservation__last-seat--adr';
  for (const key of ['scopes', 'claims', 'elements', 'relationships', 'scenarios', 'comparisons']) {
    const copy = structuredClone(draft);
    copy[key][0].id = wrong;
    assert.throws(() => validate(copy), /kind/);
  }
  for (const change of [
    (d) => (d.elements[0].id = 'reservation__customer--component'),
    (d) => (d.contract = 'ask.architecture-model@1.0.0'),
    (d) => (d.comparisons[0].id = 'overbooking'),
    (d) => (d.claims[0].sources[0].spec_ref.artifact_id = wrong),
    (d) => (d.claims[0].sources[0].spec_ref.item_id = 'LAST'),
  ]) {
    const bad = structuredClone(draft);
    change(bad);
    assert.throws(() => validate(bad), String(change));
  }
});

test('diff compares explicit renames once and still reports independent changes', (t) => {
  const { draft, root, write, model } = fixture(t);
  const next = structuredClone(draft);
  const pairs = [];
  function rename(table, record, to) {
    pairs.push({ table, from: record.id, to, reason: 'Clarify the existing responsibility' });
    record.id = to;
    return to;
  }
  const scope = rename('scopes', next.scopes[0], 'reservation__availability--scope');
  next.claims[0].scope = next.claims[2].scope = scope;
  const proposal = rename('claims', next.claims[2], 'reservation__seat-arbitration--claim');
  next.elements[4].claim = next.relationships[2].claim = next.scenarios[1].claim =
    next.comparisons[0].proposed[0] = proposal;
  const browser = rename('elements', next.elements[2], 'reservation__client--container');
  next.elements[3].parent = next.relationships[0].to = next.relationships[1].from =
    next.relationships[2].from = browser;
  const edge = rename('relationships', next.relationships[0], 'reservation__seat-request--relationship');
  for (const scenario of next.scenarios) scenario.path[0] = edge;
  next.comparisons[0].scenario = rename('scenarios', next.scenarios[0], 'reservation__concurrency--scenario');
  rename('comparisons', next.comparisons[0], 'reservation__capacity--comparison');
  const bound = bind(next, root);
  const plain = compare(model, bound);
  assert.deepEqual(plain.elements.added, [browser]);
  assert.deepEqual(plain.elements.removed, [pairs[2].from]);
  const aligned = compare(model, bound, pairs);
  assert.deepEqual(aligned.renamed, pairs);
  assert.deepEqual(aligned.metadata, []);
  for (const { table } of pairs)
    assert.deepEqual(aligned[table], { added: [], removed: [], changed: [] });

  bound.claims[2].summary = 'Inspect the atomic write';
  bound.elements[2].name = pairs[2].from; // Text is never interpreted as a reference.
  bound.scenarios.reverse();
  write('old.json', JSON.stringify(model));
  write('new.json', JSON.stringify(bound));
  write('names.json', JSON.stringify(pairs));
  const diff = JSON.parse(execFileSync(process.execPath, [
    join(import.meta.dirname, '../skills/architecture-modeling/references/architecture-model.mjs'),
    'diff', 'old.json', 'new.json', '--renames', 'names.json',
  ], { cwd: root }));
  assert.deepEqual(diff.claims.changed, [proposal]);
  assert.deepEqual(diff.elements.changed, [browser]);
  assert.deepEqual(diff.metadata, ['scenarios.order']);
  assert.deepEqual(diff.renamed, pairs);
  assert.deepEqual(compare(model, bound).elements, plain.elements);
  for (const invalid of [
    {}, [pairs[0], pairs[0]], [{ ...pairs[0], reason: ' ' }], [{ ...pairs[0], table: 'claims' }],
    [{ ...pairs[0], from: model.scopes[1].id }], [{ ...pairs[0], to: 'reservation__missing--scope' }],
    [{ ...pairs[0], to: pairs[0].from }], [{ ...pairs[0], namespace: 'different' }],
  ]) assert.throws(() => compare(model, bound, invalid), /rename/i);
  const changedType = structuredClone(draft);
  changedType.elements[0].type = 'system';
  changedType.elements[0].id = changedType.relationships[0].from = 'reservation__customer--system';
  assert.throws(() => compare(draft, changedType, [{
    table:'elements', from:draft.elements[0].id, to:changedType.elements[0].id, reason:'New role',
  }]), /rename/i);
});

test('an intended claim must resolve to one agreed spec revision', (t) => {
  const { draft, root, write } = fixture(t);
  const claim = draft.claims[0];
  claim.sources.length = 1;
  const spec_ref = claim.sources[0].spec_ref;
  const entry = { spec_ref, status: 'accepted' };
  const direct = { artifact_id: 'reservation__last-seat--specification', revision: 2, items: [{ item_id: 'no-overbooking' }] };
  for (const doc of [
    direct,
    { ...direct, status: 'superseded' },
    { ...direct, status: 'accepted', artifact_type:'requirement' },
    { ...direct, status: 'accepted', items: [{ item_id: 'no-overbooking', status: 'provisional' }] },
    { items: [{ ...entry, status: 'provisional' }] },
    { items: [{ ...entry, status: 'superseded' }] },
    { items: [entry, { ...entry, spec_ref: { ...spec_ref, observed_revision: 3 } }] },
  ]) {
    write('spec.json', JSON.stringify(doc));
    assert.throws(() => bind(draft, root), /spec/);
  }
  for (const doc of [{ ...direct, status: 'accepted', artifact_type:'spec' }, { ...direct, status: 'accepted' }, { items: [entry] }]) {
    write('spec.json', JSON.stringify(doc));
    assert.ok(inspect(bind(draft, root), root).every((s) => s.state === 'current'));
  }
  claim.status = 'Unknown';
  write('spec.json', JSON.stringify({ ...direct, status: 'provisional' }));
  const pending = bind(draft, root);
  assert.ok(differences(pending, pending.comparisons[0]).includes('unresolved-authority'));
});

test('guide distinguishes unresolved intent, contrary evidence and an actual mismatch', () => {
  const read = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url)));
  const model = read('docs/architecture/model.json');
  const guide = read('skills/code-visualization/references/examples/skill-assets.json');
  guide.revision = model.scopes[0].snapshot.commit;
  const project = () => projectGuide(model, guide).structure.elements.find((e) => e.id === 'skill-distribution__installation-plan--component');
  const intent = model.claims.find((c) => c.id === 'skill-distribution__target-preservation--claim');
  assert.throws(() => projectGuide(model, { ...guide, githubRepository: 'other/checkout' }), /repository/);
  assert.match(project().spec, /Verified/);
  assert.match(project().gap, /導入処理の保守担当者/);
  assert.deepEqual(
    project().evidence.map((s) => s.path),
    ['docs/adoption-setup.md', 'scripts/ask-setup.mjs', 'scripts/test-ask-setup-apply-integration.mjs']
  );
  assert.deepEqual(project().links, []);
  const context = projectGuide(model, guide).structure.elements.find((e) => e.id === 'skill-distribution__setup--container');
  assert.equal(context.spec, undefined);
  assert.deepEqual(context.evidence.map((r) => r.path), ['scripts/ask-setup.mjs']);
  intent.outcome = 'changed';
  assert.match(project().gap, /期待と異なる動作/);
  for (const status of ['Falsified', 'Hypothesis', 'Unknown']) {
    intent.status = status;
    if (status === 'Unknown') intent.sources = [];
    assert.match(project().spec, new RegExp(status));
    assert.match(project().gap, /判断の根拠が未確定/);
    assert.doesNotMatch(
      markdown(
        model,
        model.scopes.map(({ id }) => ({ id, state: 'current' }))
      ),
      /合意した内容/
    );
  }
});

test('a missing implementation or an unmapped scenario comparison remains visible in the guide', () => {
  const read = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url)));
  const model = read('docs/architecture/model.json');
  const guide = read('skills/code-visualization/references/examples/skill-assets.json');
  guide.revision = model.scopes[0].snapshot.commit;
  const row = model.comparisons[0];
  delete row.actual;
  row.gap = 'missing-implementation';
  const notes = () => projectGuide(model, guide).unknowns.join('\n');
  assert.match(notes(), /未実装/);
  assert.ok(notes().includes(row.next) && notes().includes(row.owner));
  assert.ok(notes().includes(model.claims.find((c) => c.id === row.intended).summary));
  Object.assign(row, { actual: 'skill-distribution__input-rejection--claim', scenario: 'skill-distribution__file-selection--scenario-unreadable', gap: 'unexpected-behavior' });
  assert.match(notes(), /期待と異なる動作/);
  assert.ok(notes().includes(model.scenarios.find((s) => s.id === row.scenario).title));
  assert.ok(notes().includes(guide.unknowns[0]));
});

test('structured specs cannot lose their identity or override their document authority', (t) => {
  const { draft, root, write } = fixture(t);
  const claim = draft.claims[0];
  const spec_ref = claim.sources[0].spec_ref;
  claim.sources = [{ role: 'spec', path: 'spec.json', line: 1 }];
  const item = { spec_ref, status: 'accepted' };
  write('spec.json', JSON.stringify({ items: [{ ...item, status: 'provisional' }] }));
  assert.throws(() => bind(draft, root), /spec/);
  claim.sources[0].spec_ref = spec_ref;
  for (const conflict of [
    { status: 'superseded' },
    { artifact_id: 'OTHER' },
    { revision: 3 },
    { items: [{ ...item, item_id: 'OTHER' }] },
  ]) {
    write('spec.json', JSON.stringify({ artifact_id: 'reservation__last-seat--specification', revision: 2, items: [item], ...conflict }));
    assert.throws(() => bind(draft, root), /spec/);
  }
  claim.sources = [{ role: 'spec', path: 'requirements', line: 1, anchor: 'Do not overbook.' }];
  write('requirements', '{booking} Do not overbook.');
  assert.ok(inspect(bind(draft, root), root).every((s) => s.state === 'current'));
  write('requirements', JSON.stringify({ items: [item], text: 'Do not overbook.' }));
  assert.throws(() => bind(draft, root), /spec_ref/);
  write('requirements', JSON.stringify([{ ...item, status: 'provisional', text: 'Do not overbook.' }]));
  assert.throws(() => bind(draft, root), /spec_ref/);
  write('requirements', '[booking] Do not overbook.');
  assert.ok(inspect(bind(draft, root), root).every((s) => s.state === 'current'));
  write('requirements', 'Do not overbook.');
  assert.ok(inspect(bind(draft, root), root).every((s) => s.state === 'current'));
});
