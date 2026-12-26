import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';

const cli = resolve(import.meta.dirname, '../skills/traceability-visualization/references/traceability.mjs');
const run = (root, ...args) => spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8' });
const json = (result, code = 0) => {
  assert.equal(result.status, code, result.stderr);
  return JSON.parse(result.stdout);
};
const requirementId = 'order__confirmed-total--requirement';
const specificationId = 'order__confirmed-total--specification';
const ref = { kind: 'architecture_constraint', artifact_id: 'order__price-calculation--architecture-constraint', item_id: 'imports', observed_revision: 2 };
const adr = { namespace: 'orders', kind: 'adr', artifact_id: 'order__price-calculation--adr-placement', observed_revision: 1 };
const rule = { kind: ref.kind, artifact_id: ref.artifact_id, item_id: ref.item_id, revision: 2,
  title: 'Only through the public boundary', status: 'active', priority: 'P0',
  enforcement: 'required', constraint_refs: [adr] };
const trace = (r, name = 'boundary') => '// @trace ' + JSON.stringify(r) + '\ntest("' + name + '", () => {});\n';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'ask-traces-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const put = (path, data) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), typeof data === 'string' ? data : JSON.stringify(data));
  };
  const profile = { projects: [{ namespace: 'orders', root: 'shared', adrs: ['adr'], records: ['spec.json'] }] };
  put('shared/adr/decision.md', '# order__price-calculation--adr-placement: Shared price\n\nStatus: Accepted\nRevision: 1\nDate: 2026-11-01\n');
  put('shared/spec.json', [
    { kind: 'requirement', artifact_id: requirementId, title: 'same amount', revision: 2,
      status: 'accepted', applies_to: ['web', 'api', 'integration'] },
    { kind: 'user_order', artifact_id: 'order__confirmed-total--user-order', title: 'new request', status: 'proposed', priority: 'P1' }
  ]);
  for (const ns of ['web', 'api']) {
    profile.projects.push({ namespace: ns, root: ns, records: ['rules.json'], tests: ['imports.test.ts'], inputs: ['src'] });
    put(ns + '/src/index.ts', 'export const version=1;');
    put(ns + '/rules.json', [{ ...rule, applies_to: [ns] }]);
    put(ns + '/imports.test.ts', trace(ref) + 'throw Error("must never be executed")');
  }
  put('projects.json', profile);
  const exec = (...args) => run(dir, 'projects.json', '--as-of', '2026-12-14', ...args);
  const get = (...args) => json(exec(...args));
  const evidence = (report, status = 'passed') => ({
    namespace: 'web', source_fingerprint: report.source_fingerprint, run_id: 'run-1', environment: 'node24', command: 'npm test',
    executed_at: '2026-12-13T02:00:00Z', results: [{ path: 'imports.test.ts', selector: 'boundary', status }]
  });
  return { dir, profile, put, exec, get, evidence };
}
const find = (r, ns) => r.records.find((row) => row.namespace === ns);
const status = (r, ns) => find(r, ns).matrix[ns];

test('same IDs stay local, explicit shared edges give downstream PR impact, unmet targets survive', (t) => {
  const { get, put, exec } = fixture(t);
  const report = get();
  assert.deepEqual(report.issues, []);
  assert.equal(report.records.length, 5);
  assert.equal(new Set(report.records.map((r) => r.key)).size, 5);
  const decision = report.records.find((r) => r.kind === 'adr');
  for (const ns of ['web', 'api']) {
    const row = find(report, ns);
    assert.equal(row.links[0].key, decision.key);
    assert.equal(row.checks.length, 1);
    assert.equal(row.checks[0].namespace, ns);
    assert.deepEqual(row.matrix, { [ns]: 'unverified' });
  }
  assert.equal(report.records.find((r) => r.kind === 'requirement').matrix.integration, 'missing');
  const changed = get('--changed', 'orders:adr/decision.md');
  assert.deepEqual(new Set(changed.impact), new Set([decision.key, find(report,'web').key, find(report,'api').key]));
  put('snapshot.json', report);
  assert.deepEqual(get('--check', 'snapshot.json'), report);
  assert.equal(exec('--fail-on-required').status, 1);
  put('api/src/index.ts', 'export const version=2;');
  assert.equal(exec('--check', 'snapshot.json').status, 1);
});

test('the same test path and selector in two projects cannot share results, changed sources invalidate pass', (t) => {
  const { get, profile, put, evidence } = fixture(t);
  const before = get();
  profile.projects[1].evidence = ['run.json'];
  put('projects.json', profile);
  put('web/run.json', evidence(before));
  assert.equal(status(get(),'web'), 'passed');
  assert.equal(status(get(),'api'), 'unverified');
  for (const s of ['failed', 'skipped', 'not_run']) {
    put('web/run.json', evidence(before, s));
    assert.equal(status(get(),'web'), s);
  }
  put('web/run.json', evidence(before));
  put('web/src/index.ts', 'export const version=2;');
  assert.equal(status(get(),'web'), 'stale');
  put('web/rules.json', [{ ...rule, revision: 3, applies_to: ['web'] }]);
  assert.equal(status(get(),'web'), 'stale');
  put('web/run.json', evidence(get()));
  assert.equal(status(get(),'web'), 'stale');
});

test('a missing project, a superseded ADR, an expired rule and conflicting identities never silently pass', (t) => {
  const { profile, put, get } = fixture(t);
  profile.projects[2].root = 'unavailable';
  put('projects.json', profile);
  assert.equal(get().projects.find((p) => p.namespace === 'api').state, 'unavailable');
  assert.equal(get().records.find((r) => r.kind === 'requirement').matrix.api, 'unknown');
  put('shared/adr/decision.md', '# order__price-calculation--adr-placement: Shared price\nStatus: Superseded\nRevision: 1');
  assert.equal(status(get(),'web'), 'stale');
  put('web/rules.json', [{ ...rule, effective_until: '2026-12-01', applies_to: ['web'] }]);
  assert.equal(status(get(),'web'), 'inactive');
  put('web/rules.json', [rule, { ...rule, revision: 3 }]);
  assert.ok(get().issues.some((i) => i.code === 'duplicate'));
});

test('unreadable or unsupported inputs remain visible and paths cannot escape project roots', (t) => {
  const { profile, dir, put, get } = fixture(t);
  for (const [path, content] of [['odd.rb', '# @trace {}'], ['broken.ts', '// @trace {no}']]) put('web/' + path, content);
  symlinkSync('../shared', join(dir,'web/link'));
  profile.projects[1].tests.push('odd.rb','broken.ts','link/spec.json','../shared/spec.json');
  put('projects.json', profile);
  const r = get();
  assert.ok(r.issues.length >= 4);
  assert.equal(r.projects.find((p) => p.namespace === 'web').state, 'unavailable');
  assert.equal(find(r,'web').checks.length, 1);
});

test('ASK ADR headings and scoped acceptance are retained without filling in missing dates', () => {
  const r = json(run(resolve(import.meta.dirname, '..'), '--adrs', 'docs/adr'));
  assert.deepEqual(r.issues, []);
  const from = path => r.records.find(x => x.source.path === 'docs/adr/' + path);
  const limited = from('0025-discarded-evaluation-result-use.md');
  assert.equal(limited.artifact_id, 'evaluation__discarded-results--adr');
  assert.match(limited.note, /result-only supervised/);
  assert.equal(limited.date, undefined);
  assert.equal(from('0020-durable-host-reference-scoring.md').status, 'proposed');
  assert.equal(from('0015-prompt-repetition-evaluation-boundary.md').date, '2026-10-21');
  assert.equal(from('0027-evaluation-task-distribution.md').status, 'accepted');
});

test('a mismatched kind cannot create an ADR, link, record or test, even when the ID exists', (t) => {
  const { get, put, exec } = fixture(t);
  put('shared/adr/wrong.md', '# ' + requirementId + ': Not an ADR\nStatus: Accepted');
  put('web/rules.json', [
    { ...rule, kind:'requirement' },
    { ...rule, constraint_refs:[{ ...adr, kind:'contract' }] },
  ]);
  put('api/imports.test.ts', trace({ ...ref, kind:'contract' }));
  const report = get();
  assert.equal(report.records.filter(r => r.kind === 'adr').length, 1);
  assert.equal(find(report, 'web'), undefined);
  assert.deepEqual(find(report, 'api').checks, []);
  assert.ok(report.issues.some(i => i.code === 'input' && i.message.includes('wrong.md')));
  assert.equal(report.issues.filter(i => i.code === 'record').length, 2);
  assert.ok(report.issues.some(i => i.code === 'annotation'));
  assert.equal(exec('--fail-on-required').status, 1);
});

test('existing executable Spec examples keep their item identity and static indexes contain no execution status', (t) => {
  const { put, get } = fixture(t);
  const base = resolve(import.meta.dirname, '../skills/spec-driven-development/references/examples');
  put('projects.json', { projects: [
    { namespace: 'js', root: base, tests: ['javascript/reservation.test.mjs'] },
    { namespace: 'py', root: base, tests: ['python/test_reservation.py'] }
  ] });
  for (const ns of ['js', 'py']) {
    const index = get('--spec-index', ns);
    assert.equal(index.items.length, 4);
    const item = index.items.find((i) => i.spec_ref.item_id === 'at-capacity');
    assert.deepEqual(item.spec_ref, { artifact_id: 'reservation__capacity--specification', item_id: 'at-capacity', observed_revision: 2 });
    assert.equal(item.lifetime, 'business');
    assert.equal(item.status, 'accepted');
    assert.equal(item.checks.length, 1);
    assert.equal('status' in item.checks[0], false);
  }
});

test('strict CI is opt-in and requires each current check, never an ambiguous or foreign result', (t) => {
  const { get, exec, profile, put, evidence } = fixture(t);
  const before = get();
  for (const namespace of ['web','api']) {
    profile.projects.find((p) => p.namespace === namespace).evidence = ['run.json'];
    put(namespace + '/run.json', { ...evidence(before), namespace });
  }
  put('projects.json', profile);
  assert.equal(exec('--fail-on-required').status, 0);
  put('api/run.json', evidence(before));
  assert.equal(status(get(),'api'), 'unknown');
  assert.equal(exec('--fail-on-required').status, 1);
  const both = evidence(before);
  both.results.push({ ...both.results[0], status:'failed' });
  put('web/run.json', both);
  assert.equal(status(get(), 'web'), 'unknown');
  put('web/run.json', { ...evidence(before), executed_at:'2027-01-01T00:00:00Z' });
  assert.equal(status(get(),'web'), 'stale');
  put('web/run.json', { ...evidence(before), results:[{ path:'imports.test.ts', selector:'other', status:'passed' }] });
  assert.equal(status(get(),'web'), 'unverified');
  assert.ok(get().issues.some((i) => i.code === 'unmatched_result'));
});

test('several tests must all pass, orphan tests are visible, removing the code scope invalidates positive evidence', (t) => {
  const { get, profile, put, evidence } = fixture(t);
  put('web/imports.test.ts', trace(ref) + trace(ref,'negative'));
  const run = evidence(get());
  profile.projects[1].evidence = ['run.json'];
  put('projects.json', profile);
  put('web/run.json', run);
  assert.equal(status(get(),'web'), 'unverified');
  run.results.push({ path:'imports.test.ts', selector:'negative', status:'failed' });
  put('web/run.json', run);
  assert.equal(status(get(),'web'), 'failed');
  delete profile.projects[1].inputs;
  put('projects.json', profile);
  run.results[1].status = 'passed';
  put('web/run.json', { ...run, source_fingerprint:get().source_fingerprint });
  assert.equal(status(get(),'web'), 'unverified');
  put('web/imports.test.ts', trace({ ...ref, item_id:'missing' }));
  assert.ok(get().issues.some((i) => i.code === 'orphan'));
});

test('proposals do not replace an ADR, adopted replacements flag a conflict and propagate to descendants', (t) => {
  const { get, put } = fixture(t);
  function replacement(status) {
    put('shared/adr/next.md', '# order__price-calculation--adr-server: New\nStatus: ' + status + '\nSupersedes: order__price-calculation--adr-placement\nRevision: 1');
  }
  replacement('Proposed');
  assert.equal(status(get(),'api'), 'unverified');
  replacement('Accepted');
  assert.ok(get().issues.some((i) => i.code === 'conflict'));
  assert.equal(status(get(),'api'), 'stale');
  put('web/rules.json', [{ ...rule, applies_to:['web'], constraint_refs:[ref] }]);
  assert.ok(get().issues.some((i) => i.code === 'cycle'));
  put('web/rules.json', [{ ...rule, applies_to:['web'], constraint_refs:[{ namespace:'orders', artifact_id:'order__unavailable--requirement', observed_revision:2 }] }]);
  assert.ok(get().issues.some((i) => i.code === 'unresolved'));
});

test('versioned C4 references add context only and a saved Spec projection never turns into evidence', (t) => {
  const { get, put, exec } = fixture(t);
  const project = { namespace:'orders', root:'shared', records:['spec.json'], models:['model.json'] };
  const spec = { artifact_id:'reservation__last-seat--specification', item_id:'no-overbooking', revision:2, kind:'specification',
    lifetime:'business', status:'accepted', applies_to:['web'] };
  const model = JSON.parse(readFileSync(resolve(import.meta.dirname, '../skills/architecture-modeling/references/last-seat.json')));
  put('projects.json', { projects:[project] });
  put('shared/spec.json', [spec]);
  put('shared/model.json', model);
  const report = get();
  assert.match(report.records[0].note, /model.json.*promise.*booking/);
  assert.equal(report.records[0].matrix.web, 'missing');
  const specSource = m => m.claims.flatMap(c => c.sources).find(s => s.spec_ref);
  for (const change of [
    m => { specSource(m).spec_ref.namespace = 'elsewhere'; },
    m => { specSource(m).spec_ref.kind = 'requirement'; },
    m => { delete specSource(m).spec_ref.item_id; },
    m => { m.elements[0].type = 'adr'; },
    m => m.claims.push(m.claims[0]),
    m => m.elements.push(m.elements[0]),
  ]) {
    const invalid = structuredClone(model);
    change(invalid);
    put('shared/model.json',invalid);
    const rejected = get();
    assert.ok(rejected.issues.some(i => i.code === 'input'));
    assert.equal(rejected.records[0].note,undefined);
  }
  put('shared/model.json', model);
  const index = get('--spec-index','orders');
  put('shared/local.json', index);
  assert.equal(exec('--spec-index','orders','--check','shared/local.json').status, 0);
  put('shared/spec.json', [{ ...spec, revision:3 }]);
  assert.ok(get().issues.some((i) => i.code === 'model_ref'));
  assert.notEqual(exec('--spec-index','orders','--check','shared/local.json').status, 0);
  put('projects.json', { projects:[{ namespace:'orders', root:'shared', indexes:['local.json'] }] });
  assert.ok(get().records[0].gaps.some((s) => s.includes('local.json')));
});

test('the runnable example distinguishes actual unit results from an old check and absent integration', () => {
  // The demo owns a separate node:test run in the child.
  const { NODE_TEST_CONTEXT, ...env } = process.env;
  const r = json(spawnSync(process.execPath, [join(dirname(cli),'example/demo.mjs'), 'json'], { encoding:'utf8', env }));
  assert.equal(r.records.length, 10);
  assert.equal(r.records.flatMap(row => row.links).length, 7);
  assert.deepEqual(r.issues.map(i => [i.namespace, i.code]), [['api', 'revision']]);
  assert.equal(r.records.flatMap((row) => row.checks).filter((c) => c.evidence?.result === 'passed').length, 4);
  const promise = r.records.find((row) => row.kind === 'requirement');
  assert.deepEqual(promise.matrix, { api:'passed', web:'passed', integration:'missing' });
  assert.equal(status(r,'web'), 'passed');
  assert.equal(status(r,'api'), 'stale');
});

test('selector ambiguity, including an unannotated second definition, cannot reuse one run result', (t) => {
  const { profile, put, get, evidence, exec } = fixture(t);
  profile.projects[1].evidence = ['run.json'];
  put('projects.json', profile);
  put('web/rules.json', [rule, { ...rule, artifact_id:'order__display--architecture-constraint' }]);
  for (const extra of [trace({ ...ref, artifact_id:'order__display--architecture-constraint' }), 'test("boundary", () => {});',
    'it (\n "boundary", () => {});', ' test("boundary", () => {});',
    ' test(/* duplicate */ "boundary", () => {});', 'it(\n // another case\n "boundary", () => {});',
    'it(// duplicate\u2028 "boundary", () => {});', 'it(// duplicate\u2029 "boundary", () => {});',
    '// Another case.\nit("boundary", () => {});',
    'test("bound\\u0061ry", () => {});']) {
    put('web/imports.test.ts', (extra.startsWith(' ') ? trace(ref).trimEnd() : trace(ref)) + extra);
    put('web/run.json', evidence(get()));
    const report = get();
    assert.ok(report.issues.some((i) => i.code === 'ambiguous_selector'));
    assert.ok(report.records.flatMap((r) => r.checks).every((c) => c.status !== 'passed'));
    assert.equal(exec('--fail-on-required').status, 1);
  }
});

test('a RegExp.test value is not a test selector', (t) => {
  const { profile, put, get, evidence } = fixture(t);
  put('web/imports.test.ts', trace(ref) + '/^src/.test("src\\\\windows");');
  const run = evidence(get());
  profile.projects[1].evidence = ['run.json'];
  put('projects.json', profile);
  put('web/run.json', run);
  assert.equal(status(get(), 'web'), 'passed');
});

test('imported indexes cannot establish direct or upstream authority', (t) => {
  const { profile, put, get, evidence, exec } = fixture(t);
  const spec = { kind:'specification', artifact_id:specificationId, item_id:'confirm', observed_revision:1 };
  const { kind, ...spec_ref } = spec;
  put('web/index.json', { items:[{ spec_ref, status:'accepted', source:{ path:'spec.json' } }] });
  profile.projects[1].indexes = ['index.json'];
  profile.projects[1].evidence = ['run.json'];
  put('projects.json',profile);
  put('web/rules.json', [{ ...rule, constraint_refs:[spec] }]);
  put('web/imports.test.ts', trace(ref) + trace(spec, 'direct'));
  const run = evidence(get());
  run.results.push({ ...run.results[0], selector:'direct' });
  put('web/run.json',run);
  assert.deepEqual(get().records.filter((r) => r.namespace === 'web').map((r) => r.matrix.web), ['unknown','unknown']);
  assert.equal(exec('--fail-on-required').status, 1);
});

test('static index retains missing obligations independently of run state, and rejects unversioned test refs', (t) => {
  const { put, get, exec } = fixture(t);
  const spec = { ...ref, kind:'specification', artifact_id:specificationId };
  put('web/rules.json', [{ ...rule, kind:'specification', artifact_id:specificationId, applies_to:['web','api','integration'], lifetime:'business' }]);
  put('web/imports.test.ts', trace(spec));
  const index = get('--spec-index','web');
  assert.deepEqual(index.items[0].gaps, ['api · 検査との対応なし','integration · 検査との対応なし']);
  put('saved.json', index);
  put('web/imports.test.ts', trace({ ...spec, observed_revision:undefined }));
  assert.notEqual(exec('--spec-index','web').status, 0);
  assert.equal(exec('--spec-index','web','--check','saved.json').status, 1);
});

test('PR impact includes shared rules without tests for the changed implementation', () => {
  const r = json(run(dirname(cli), 'example/projects.json', '--changed', 'api:order.mjs'));
  const ids = r.records.filter((row) => r.impact.includes(row.key)).map((row) => row.artifact_id);
  for (const id of ['order__discount-rounding--domain-rule','order__price-calculation--contract',ref.artifact_id,specificationId]) assert.ok(ids.includes(id), id);
});

test('upstream effective dates, incomplete Markdown links and qualified decisions limit reuse', (t) => {
  const { profile, put, get, evidence } = fixture(t);
  profile.projects[1].evidence = ['run.json'];
  put('projects.json', profile);
  for (const metadata of ['Status: Accepted\nEffective from: 2026-12-14', 'Status: Accepted-in-principle',
    'Status: Accepted for one billing flow only', 'Status: Accepted\nUpstream refs: {bad}']) {
    put('shared/adr/decision.md', '# order__price-calculation--adr-placement: shared\nRevision: 1\n' + metadata);
    put('web/run.json', evidence(get()));
    assert.notEqual(status(get(),'web'), 'passed', metadata);
  }
});

test('one document revision per namespace and kind, malformed siblings cannot hide healthy records', (t) => {
  const { put, get, exec } = fixture(t);
  const first = { ...rule, kind:'specification', artifact_id:specificationId, lifetime:'architecture' };
  const last = { ...first, item_id:'last', revision:3 };
  put('web/rules.json', [first, last]);
  put('web/imports.test.ts', trace({ ...ref, kind:'specification', artifact_id:specificationId }));
  assert.ok(get().issues.some((i) => i.code === 'conflicting_revisions'));
  assert.notEqual(exec('--spec-index', 'web').status, 0);
  put('web/rules.json', [first, { ...first, revision:0 }, { ...last, revision:2 }]);
  const partial = get();
  assert.equal(partial.records.filter((r) => r.namespace === 'web').length, 2);
  assert.ok(partial.issues.some((i) => i.message.includes('rules.json#/1')));
  put('shared/adr/decision.md', '# order__price-calculation--adr-placement: shared\nStatus: Accepted\nRevision: 2\nRevision: 1');
  assert.ok(get().issues.some((i) => i.namespace === 'orders'));
  put('shared/adr/decision.md', '# order__price-calculation--adr-placement: shared\nStatus: Proposed');
  assert.ok(get().records.find((r) => r.kind === 'adr').gaps.length > 0);
});

test('static checks reject unversioned dependencies on authoritative records', (t) => {
  const { put, get, exec } = fixture(t);
  const spec = { ...rule, kind:'specification', artifact_id:specificationId, lifetime:'architecture' };
  put('web/imports.test.ts', trace({ ...ref, kind:'specification', artifact_id:specificationId }));
  put('web/rules.json', [spec]);
  put('saved.json', get('--spec-index','web'));
  for (const field of ['constraint_refs','upstream_refs']) {
    put('web/rules.json', [{ ...spec, [field]:[{ ...adr, observed_revision:undefined }] }]);
    assert.ok(get().issues.some((i) => i.code === 'incomplete_ref'));
    assert.notEqual(exec('--spec-index','web').status, 0);
    assert.equal(exec('--spec-index','web','--check','saved.json').status, 1);
  }
});

test('empty, continued or incompatible ADR headers cannot erase an upstream obligation', (t) => {
  const { get, put } = fixture(t);
  for (const field of ['Upstream refs:', 'Upstream refs:\n  [{"artifact_id":"order__price-calculation--adr-currency"}]',
    'Upstream: order__price-calculation--adr-currency\nUpstream refs: []', 'Upstream refs: []\nExtends: order__price-calculation--adr-currency', 'Revision:']) {
    put('shared/adr/decision.md', '# order__price-calculation--adr-placement: shared\nRevision: 1\nStatus: Accepted\n' + field);
    const r = get();
    assert.ok(r.issues.some((i) => i.namespace === 'orders'), field);
    assert.equal(status(r, 'web'), 'unknown');
  }
});

test('executable specs retain artifact and item dependencies and distinguish match from run', (t) => {
  const { put, profile, evidence, get, exec } = fixture(t);
  const { projects } = profile;
  delete projects[1].records;
  projects[1].evidence = ['run.json'];
  put('projects.json', profile);
  function use(parent) {
    const meta = { artifact_type:'spec', artifact_id:specificationId, status:'accepted', revision:1,
      upstream_refs:[parent], enforcement:'required' };
    const item = { item_id:'confirm', lifetime:'business', constraint_refs:[adr] };
    put('web/imports.test.ts', '// @spec ' + JSON.stringify(meta) + '\n// @acceptance ' +
      JSON.stringify(item) + '\ntest("boundary", () => {});');
    put('web/run.json', evidence(get()));
    return find(get(),'web');
  }
  const parent = { namespace:'orders', kind:'requirement', artifact_id:requirementId, observed_revision:2 };
  const valid = use(parent);
  assert.deepEqual(valid.links.map((l) => l.relation), ['upstream','constraint']);
  assert.equal(valid.matrix.web, 'passed');
  assert.equal(use({ ...parent, artifact_id:'order__unavailable--requirement' }).matrix.web, 'unknown');
  assert.notEqual(exec('--spec-index','web').status, 0);
  put('shared/adr/decision.md', '# order__price-calculation--adr-placement: shared\nRevision: 1\nStatus: Accepted for billing');
  const limited = use(parent);
  assert.equal(limited.matrix.web, 'unknown');
  assert.equal(limited.checks[0].status, 'unknown');
  assert.equal(limited.checks[0].evidence.result, 'passed');
});

test('an identical addition reuses a single logical spec covered by multiple tests', t => {
  const { put, get } = fixture(t);
  const data = { artifact_id:'order__total--specification', revision:1, status:'accepted', applies_to:['web'] };
  const item = { item_id:'display', title:'Show total' };
  put('projects.json',{ projects:[{ namespace:'web', root:'web', tests:['multiple.mjs'] }] });
  put('web/multiple.mjs','// @spec ' + JSON.stringify({artifact_type:'spec', ...data}) + '\n'
    + ['zero','multiple'].map(name => '// @acceptance ' + JSON.stringify(item) + '\ntest("' + name + '",()=>{});\n').join(''));
  put('proposals.json',[{namespace:'web', record:{...data,kind:'specification',...item}}]);
  const preview = get('--additions','proposals.json');
  assert.equal(preview.records.length,1);
  assert.equal(preview.records[0].checks.length,2);
  assert.equal(preview.additions[0].action,'reuse');
});

test('an external index cannot silently change a qualified ref to a local spec', t => {
  const { get, put } = fixture(t);
  put('projects.json',{projects:[{namespace:'web',root:'web',indexes:['index.json']}]});
  for (const extra of [{namespace:'other'},{kind:'adr'}]) {
    const spec_ref = {artifact_id:specificationId,item_id:'confirm',observed_revision:1,...extra};
    put('web/index.json',{items:[{spec_ref,source:{path:'spec.json'}}]});
    const report = get();
    assert.ok(report.issues.some(i => i.code === 'input'));
    assert.deepEqual(report.records,[]);
  }
});

test('a generated spec index can only be imported under the namespace that owns it', t => {
  const { put, get } = fixture(t);
  put('projects.json',{projects:[{namespace:'api',root:'api',records:['spec.json']}]});
  const spec = { kind:'specification', artifact_id:specificationId, item_id:'confirm', revision:1, status:'accepted' };
  put('api/spec.json',[spec]);
  const index = get('--spec-index','api');
  put('web/index.json',index);
  const contract = { kind:'contract',artifact_id:'order__total--contract',revision:1,status:'active',
    upstream_refs:[{kind:spec.kind,artifact_id:spec.artifact_id,item_id:spec.item_id,observed_revision:1}] };
  put('web/contract.json',contract);
  const load = namespace => {
    put('projects.json',{ projects:[{namespace,root:'web',indexes:['index.json'],records:['contract.json']}] });
    return get();
  };
  const api = load('api');
  assert.equal(api.records.length,2);
  assert.ok(api.records.find(r => r.kind === 'contract').links[0].key);
  const web = load('web');
  assert.equal(web.records.length,1);
  assert.ok(web.issues.some(i => i.code === 'input'));
  assert.equal(web.records[0].links[0].key,undefined);
});
