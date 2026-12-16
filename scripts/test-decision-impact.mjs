import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { validateSchemaValue } from './json-schema-validation.mjs';

const refs = resolve(import.meta.dirname, '../skills/traceability-visualization/references');
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const schema = read(join(refs, 'schemas/decision-impact.schema.json'));
const date = '2026-12-16';
const explain = ['--explain', 'decisions/ref.json', '--as-of', date];
const annotations = ['--annotations', 'decisions/annotations.json'];
const change = id => ['--change', 'decisions/change-' + id + '.json'];
const has = (row, id, namespace) => row.subject.artifact_id === id && (!namespace || row.subject.namespace === namespace);
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'ask-decision-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(join(refs, 'example'), dir, { recursive: true });
  const get = p => read(join(dir, p));
  const put = (p, doc) => writeFileSync(join(dir, p), JSON.stringify(doc, null, 2) + '\n');
  const run = (...args) => spawnSync(process.execPath, [join(refs, 'decision-impact.mjs'), 'projects.json', ...args],
    { cwd: dir, encoding: 'utf8', maxBuffer: 4e6 });
  const ok = (...args) => {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  const json = (...args) => {
    const result = JSON.parse(ok(...args));
    assert.deepEqual(validateSchemaValue(result.impact, schema), []);
    return result;
  };
  return { dir, get, put, run, ok, json };
}

test('preserve five file hits, explain upstream via a consumer, keep same-ID checks and unknown authority separate', t => {
  const { json, ok } = fixture(t);
  const { impact, trace } = json(...explain, '--changed', 'orders:price.md');
  assert.equal(trace.impact.length, 5);
  assert.equal(impact.coverage, 'partial');
  assert.deepEqual(impact.entries.find(e => has(e, 'R-12')).path.map(s => [s.direction, s.via, s.to.artifact_id]),
    [['reverse','constraint','API-04'], ['forward','upstream','R-12']]);
  assert.ok(impact.entries.every(e => e.action === 'inspect' && !e.decision_by));
  assert.equal(impact.entries[0].decision, 'unresolved');
  assert.ok(impact.entries.some(e => has(e, 'C-01', 'api') && e.gaps.some(g => /旧版/.test(g))));
  assert.ok(impact.entries.some(e => has(e, 'C-01', 'web') && !e.gaps.some(g => /旧版/.test(g))));
  assert.ok(!impact.entries.some(e => has(e, 'DR-01')));
  const md = ok(...explain, '--format', 'markdown');
  for (const label of ['注文チーム', 'R-12', 'API-04', '旧版', 'integration', 'price.md', '未確認']) assert.ok(md.includes(label), label);
});

test('proposals never create edges or approvals, unrelated broken anchors do not hide valid candidates', t => {
  const { get, put, json, run } = fixture(t);
  const result = json(...change('design'), ...annotations);
  assert.equal(result.annotations.length, 5);
  assert.equal(result.annotations.filter(a => a.via === 'unlinked').length, 1);
  assert.ok(result.impact.entries.every(e => e.path.every(s => s.via !== 'unlinked')));
  const doc = get('decisions/annotations.json');
  doc.annotations[1].standing = 'recorded';
  put('bad.json', doc);
  assert.equal(run(...explain, '--annotations', 'bad.json').status, 2);
  doc.annotations[1].standing = 'proposed';
  doc.annotations[0].source.anchor = '注文の応答に確定総額を含める';
  doc.annotations[1].source.path = '../private';
  doc.annotations[2].subject.observed_revision = 1;
  doc.annotations[3].source.sha256 = '0'.repeat(64);
  put('bad.json', doc);
  const partial = json(...explain, '--annotations', 'bad.json');
  assert.equal(partial.annotations.length, 1);
  assert.equal(partial.impact.gaps.filter(g => g.includes('注釈')).length, 4);
  assert.notEqual(partial.query_fingerprint, result.query_fingerprint);
});

test('invalid dates, missing item, changed fingerprint, ambiguous start and option conflicts fail closed', t => {
  const { get, put, run } = fixture(t);
  const doc = get('decisions/change-design.json');
  for (const patch of [{ as_of: '2026-02-29' }, { source_fingerprint: '0'.repeat(64) }, { approved: true }]) {
    put('bad.json', { ...doc, ...patch });
    assert.equal(run('--change','bad.json').status, 2);
  }
  put('bad.json', { ...doc.deltas[0].subject, item_id:'absent' });
  assert.equal(run('--explain','bad.json').status, 2);
  assert.equal(run(...explain, ...change('design')).status, 2);
  const profile = get('projects.json');
  profile.projects[0].records.push('dup.json');
  put('shared/dup.json', { kind:'adr', artifact_id:'ADR-07', revision:1 });
  put('projects.json', profile);
  assert.equal(run(...explain).status, 2);
});

test('a missing root, stale links and cycles stay visible without following siblings or executing inputs', t => {
  const { dir, get, put, json } = fixture(t);
  const rows = get('shared/records.json');
  const requirement = { kind:'requirement', artifact_id:'R-12', observed_revision:2 };
  rows.push({ kind:'contract', artifact_id:'sibling', revision:1, status:'active', upstream_refs:[requirement] });
  rows[0].upstream_refs = [requirement];
  rows[2].constraint_refs[0].observed_revision = 7;
  put('shared/records.json', rows);
  const p = get('projects.json');
  p.projects[2].root = 'absent';
  put('projects.json', p);
  writeFileSync(join(dir, 'web/order.mjs'), 'throw Error("never execute");');
  const { trace, impact } = json(...explain);
  for (const code of ['cycle','input','revision']) assert.ok(trace.issues.some(i => i.code === code), code);
  assert.ok(!impact.entries.some(e => has(e, 'sibling')));
  assert.ok(impact.entries.some(e => has(e, 'C-01','web')));
  assert.equal(impact.coverage, 'partial');
  assert.ok(impact.entries.length < 20);
});

test('root symlinks are not followed', { skip: process.platform === 'win32' }, t => {
  const { dir, get, put, json } = fixture(t);
  symlinkSync('api', join(dir, 'alias'));
  const profile = get('projects.json');
  profile.projects[2].root = 'alias';
  put('projects.json', profile);
  const { trace } = json(...explain);
  assert.equal(trace.projects[2].state, 'unavailable');
  assert.ok(!trace.records.some(r => r.namespace === 'api'));
});
