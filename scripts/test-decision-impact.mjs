import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { build } from '../skills/traceability-visualization/references/matrix.mjs';
import { hash } from '../skills/traceability-visualization/references/sources.mjs';
import { validateSchemaValue } from './json-schema-validation.mjs';

const refs = resolve(import.meta.dirname, '../skills/traceability-visualization/references');
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const schema = read(join(refs, 'schemas/decision-impact.schema.json'));
const date = '2026-12-16';
const ids = {
  requirement: 'order__confirmed-total--requirement',
  specification: 'order__confirmed-total--specification',
  placement: 'order__price-calculation--adr-placement',
  contract: 'order__price-calculation--contract',
  boundary: 'order__price-calculation--architecture-constraint',
  rounding: 'order__discount-rounding--domain-rule',
};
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
  const plan = (patch = {}, day = date) => {
    const change = get('decisions/change-design.json');
    Object.assign(change.deltas[0], patch);
    change.as_of = day;
    change.source_fingerprint = build(get('projects.json'), dir, { asOf:day }).source_fingerprint;
    put('plan.json', change);
    return ['--change','plan.json'];
  };
  const locator = (namespace, path, anchor) => ({
    namespace, path, anchor, sha256:hash(readFileSync(join(dir, namespace === 'orders' ? 'shared' : namespace, path))),
  });
  return { dir, get, put, run, ok, json, plan, locator };
}

test('preserve five file hits, explain upstream via a consumer, keep same-ID checks and unknown authority separate', t => {
  const { json, ok } = fixture(t);
  const { impact, trace } = json(...explain, '--changed', 'orders:price.md');
  assert.equal(trace.impact.length, 5);
  assert.equal(impact.coverage, 'partial');
  assert.deepEqual(impact.entries.find(e => has(e, ids.requirement)).path.map(s => [s.direction, s.via, s.to.artifact_id]),
    [['reverse','constraint',ids.contract], ['forward','upstream',ids.requirement]]);
  assert.ok(impact.entries.every(e => e.action === 'inspect' && !e.decision_by));
  assert.equal(impact.entries[0].decision, 'unresolved');
  assert.ok(impact.entries.some(e => has(e, ids.boundary, 'api') && e.gaps.some(g => /旧版/.test(g))));
  assert.ok(impact.entries.some(e => has(e, ids.boundary, 'web') && !e.gaps.some(g => /旧版/.test(g))));
  assert.ok(!impact.entries.some(e => has(e, ids.rounding)));
  const md = ok(...explain, '--format', 'markdown').replaceAll('\\_', '_');
  for (const label of ['注文チーム', ids.requirement, ids.contract, '旧版', 'integration', 'price.md', '未確認']) assert.ok(md.includes(label), label);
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
  put('shared/dup.json', { kind:'adr', artifact_id:ids.placement, revision:1 });
  put('projects.json', profile);
  assert.equal(run(...explain).status, 2);
});

test('a missing root, stale links and cycles stay visible without following siblings or executing inputs', t => {
  const { dir, get, put, json } = fixture(t);
  const rows = get('shared/records.json');
  const requirement = { kind:'requirement', artifact_id:ids.requirement, observed_revision:2 };
  rows.push({ kind:'contract', artifact_id:'order__tax-breakdown--contract', revision:1, status:'active', upstream_refs:[requirement] });
  rows[0].upstream_refs = [requirement];
  rows[2].constraint_refs[0].observed_revision = 7;
  put('shared/records.json', rows);
  const p = get('projects.json');
  p.projects[2].root = 'absent';
  put('projects.json', p);
  writeFileSync(join(dir, 'web/order.mjs'), 'throw Error("never execute");');
  const { trace, impact } = json(...explain);
  for (const code of ['cycle','input','revision']) assert.ok(trace.issues.some(i => i.code === code), code);
  assert.ok(!impact.entries.some(e => has(e, 'order__tax-breakdown--contract')));
  assert.ok(impact.entries.some(e => has(e, ids.boundary,'web')));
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

test('four deltas distinguish adopted method, public contract, observable outcome and a helper', t => {
  const { json, get, put, ok } = fixture(t);
  const result = json(...change('design'), ...annotations);
  const rows = result.impact.entries;
  const first = (entries, id, ns) => entries.find(e => has(e, id, ns));
  assert.equal(first(rows, ids.placement).action, 'edit');
  assert.equal(first(rows, ids.placement).decision, 'unresolved');
  assert.equal(first(rows, ids.requirement).action, 'keep');
  assert.equal(first(rows, ids.contract).action, 'keep');
  assert.equal(first(rows, ids.boundary,'web').action, 'reconsider');
  assert.equal(first(rows, ids.boundary,'api').action, 'inspect');
  assert.equal(first(rows, ids.specification).action, 'keep');
  const business = json(...change('business')).impact.entries;
  assert.equal(first(business, ids.requirement).decision_by, '商品責任者');
  assert.equal(first(business, ids.specification).action, 'reconsider');
  assert.equal(first(business, ids.contract).action, 'keep');
  const api = json(...change('api')).impact.entries;
  assert.equal(first(api, ids.contract).action, 'edit');
  assert.match(first(api, ids.contract).recheck.join(), /移行/);
  const helper = json(...change('helper')).impact.entries;
  assert.equal(first(helper, ids.boundary).action, 'keep');
  assert.equal(first(helper, ids.boundary).decision, 'no_new_decision');
  assert.match(first(helper, ids.boundary).recheck.join(), /反例/);
  const doc = get('decisions/change-design.json');
  doc.case_id = 'anything';
  doc.deltas[0].aspect = 'implementation';
  doc.deltas[0].description = '動作を変えずに分割';
  put('other.json',doc);
  const other = json('--change','other.json');
  assert.equal(other.impact.entries[0].action, 'keep');
  const comparison = JSON.parse(ok(...change('design'), ...change('helper')));
  assert.equal(comparison.cases.length, 2);
  assert.deepEqual(comparison.cases.map(c => c.impact.entries[0].action), ['edit','keep']);
});

test('the verified evaluation is scoped to the exact question. Bad authority, changed content and missing paths fail', t => {
  const { json, run, get, put, ok } = fixture(t);
  const args = [...change('design'), ...annotations];
  const { query_fingerprint, impact } = json(...args);
  const first = impact.entries[0];
  const source = get('decisions/annotations.json').annotations[1].source;
  first.assessments = [{ question:'指定された方式か', against:first.subject, source,
    necessity:'specified', binding:'binding', explanation:'採択された設計判断を確認' }];
  const input = { query_fingerprint, impact };
  const enrich = (...options) => run(...options, '--evaluation','review.json');
  put('review.json', input);
  const withReview = json(...args, '--evaluation', 'review.json');
  assert.equal(withReview.impact.entries[0].assessments.length, 1);
  // Applying an assessment must not re-add the original checks in another language.
  const page = ok(...args, '--evaluation','review.json','--format','html','--lang','en');
  const {decisions:[view]} = JSON.parse(page.match(/<script id="data" type="application\/json">(.+?)<\/script>/u)[1]);
  assert.deepEqual(view.rows.map(r => r.details.filter(([k]) => ['再検証','要確認'].includes(k)).length),
    impact.entries.map(e => e.recheck.length + e.gaps.length));
  assert.ok(view.rows[0].details.some(([,v]) => v.includes(first.assessments[0].explanation)));
  assert.equal(enrich(...change('design')).status, 2);
  const delta = get('decisions/change-design.json');
  delta.deltas[0].description += '別案';
  put('other.json', delta);
  assert.equal(enrich('--change','other.json', ...annotations).status, 2);
  for (const patch of [{ decision:'required',decision_by:'注文チーム' }, { decision:'no_new_decision' },
    { path:impact.entries[1].path }, { action:'retire_candidate' }]) {
    put('review.json', { query_fingerprint, impact:{ ...impact, entries:[{ ...first, ...patch }] } });
    assert.equal(enrich(...args).status, 2);
  }
  first.assessments[0].source.sha256 = '0'.repeat(64);
  put('review.json', input);
  assert.equal(enrich(...args).status, 2);
});

// @trace {"kind":"specification","artifact_id":"development__decision--specification","observed_revision":1,"item_id":"decision","check_kind":"integration"}
test('moved and deleted consumers are visible with both input revisions, without losing the earlier consumer', t => {
  const { dir, get, put, json } = fixture(t);
  cpSync(join(dir, 'web'),join(dir, 'oldweb'),{ recursive:true });
  const old = get('projects.json');
  old.projects[1].root = 'oldweb';
  put('old.json', old);
  const rule = get('web/rule.json');
  rule.artifact_id = 'order__display--architecture-constraint';
  put('web/rule.json',rule);
  const diff = json(...explain, '--before','old.json').comparison;
  assert.ok(diff.removed.some(d => d.subject.namespace === 'web' && d.subject.artifact_id === ids.boundary));
  assert.ok(diff.added.some(d => d.subject.artifact_id === 'order__display--architecture-constraint'));
  assert.ok(diff.previous.entries.some(e => has(e,ids.boundary,'web')));
});

test('standalone HTML treats input as text, keeps four cases, evidence paths and the existing graph', t => {
  const { get, put, ok, run } = fixture(t);
  const doc = get('decisions/change-design.json');
  doc.deltas[0].description = '</script><img src="https://example.org/">';
  put('unsafe.json', doc);
  const args = ['--change','unsafe.json', ...change('helper'), ...change('api'), ...change('business')];
  const page = ok(...args, '--format', 'html');
  assert.doesNotMatch(page, /<img src|\.innerHTML\s*=/i);
  assert.match(page, /Content-Security-Policy/);
  assert.match(page, /変更案/);
  assert.match(page, /関係図/);
  assert.equal(run(...args, ...change('api')).status, 2);
  assert.equal(run(...args, '--as-of','2023-12-17').status, 2);
});

test('a removed start is historical only, with previous checks, no invented replacement or current authority', t => {
  const { get, put, json, ok, run, plan } = fixture(t);
  const original = get('projects.json');
  put('before.json', original);
  delete original.projects[0].adrs;
  put('projects.json',original);
  const args = [...plan({ operation:'remove' }), '--before','before.json'];
  const diff = json(...args);
  assert.equal(diff.impact.coverage,'partial');
  assert.equal(diff.impact.entries[0].action,'inspect');
  assert.ok(diff.comparison.previous.entries.some(e => has(e,ids.boundary,'web') && e.recheck.length));
  assert.ok(diff.comparison.removed.some(d => d.basis.artifact_id === ids.placement));
  assert.ok(!diff.trace.records.some(r => r.artifact_id === ids.placement));
  assert.match(ok(...args,'--format','markdown'), /変更前のみ/);
  assert.match(ok(...explain,'--before','before.json','--format','html'), /order__price-calculation--adr-placement/);
  assert.equal(run(...plan(), '--before','before.json').status,2);
});

test('same source with multiple reference roles cannot make background into a binding assessment', t => {
  const { get, put, json, run, plan, locator } = fixture(t);
  const rule = get('web/rule.json');
  rule.context_refs = rule.constraint_refs;
  rule.upstream_refs = rule.constraint_refs;
  put('web/rule.json', rule);
  const rows = get('shared/records.json');
  rows[4].context_refs = rule.constraint_refs;
  rows[4].enforcement = 'required';
  put('shared/records.json', rows);
  const args = plan();
  const { impact, query_fingerprint } = json(...args);
  const paths = impact.entries.filter(e => has(e,ids.boundary,'web'));
  assert.deepEqual(new Set(paths.map(e => e.path[0].via)),new Set(['constraint','upstream','context']));
  assert.equal(paths.find(e => e.path[0].via === 'context').decision,'no_new_decision');
  const background = impact.entries.find(e => has(e,ids.rounding));
  assert.equal(background.action,'inspect');
  background.assessments = [{ question:'必須か', against:background.subject, binding:'binding', necessity:'specified',
    explanation:'この文書でも同じ設計に言及している', source:locator('orders','records.json',rows[4].title) }];
  put('claim.json',{ query_fingerprint, impact });
  assert.equal(run(...args,'--evaluation','claim.json').status,2);
});

test('a stale dependency on a customer contract cannot support a current decision, even without matrix cells', t => {
  const { dir, put, get, json, plan } = fixture(t);
  const path = join(dir,'shared/price.md');
  const initial = readFileSync(path,'utf8').replace('- Applies to: web, api','- Authority: 設計責任者');
  const rows = get('shared/records.json');
  rows.push({kind:'contract', artifact_id:'order__price-calculation--contract-customer', revision:2, title:'顧客が計算方法を指定する',
    enforcement:'required', status:'active', applies_to:['web'], authority:'契約責任者'});
  put('shared/records.json',rows);
  const update = revision => writeFileSync(path,initial.replace('## Decision',
    '- Constraint refs: '+JSON.stringify([{kind:'contract',artifact_id:'order__price-calculation--contract-customer',observed_revision:revision}])+'\n\n## Decision'));
  update(1);
  const uncertain = json(...plan()).impact.entries[0];
  assert.equal(uncertain.action,'inspect');
  assert.equal(uncertain.decision,'unresolved');
  update(2);
  const current = json(...plan()).impact.entries;
  assert.equal(current[0].decision_by,'設計責任者');
  const contract = current.find(e => has(e,'order__price-calculation--contract-customer'));
  assert.equal(contract.action,'keep');
  assert.match(contract.recheck.join(' '), /契約/);
});

test('only a current, scoped, simultaneous conflict changes the proposal. Unknown or stale observations stay local', t => {
  const { dir, get, put, plan, json, locator } = fixture(t);
  const left = get('decisions/ref.json');
  const right = { namespace:'orders',kind:'contract',artifact_id:'order__price-calculation--contract-conflicting',observed_revision:1 };
  const condition = { namespace:'orders',kind:'domain_rule',artifact_id:ids.rounding,observed_revision:1 };
  const path = join(dir,'shared/price.md');
  const marker = '[conflicts_with orders/contract/order__price-calculation--contract-conflicting@1]';
  writeFileSync(path,readFileSync(path,'utf8').replace('## Decision',
    '- Related spec refs: '+JSON.stringify([right])+'\n\n## Decision')+marker+'\n');
  const records = get('shared/records.json');
  records.push({kind:'contract',artifact_id:'order__price-calculation--contract-conflicting',revision:1,status:'active',applies_to:['web'],effective_until:'2026-12-17'});
  put('shared/records.json',records);
  const notes = {contract:'ask.decision-annotations@0.2.0',annotations:[{
    subject:left,basis:right,via:'related',standing:'recorded',meaning:'conflicts_with',
    source:locator('orders','price.md',marker),when_all:[condition],
  }]};
  function assess(targets = ['web'], day = date) {
    put('notes.json',notes);
    return json(...plan({ targets },day),'--annotations','notes.json');
  }
  assert.equal(assess().annotations[0].applicability,'unknown');
  notes.observations = [{subject:condition,applies:true,source:locator('orders','records.json',records[4].title)}];
  assert.match(assess().impact.entries[0].reason, /両立しない/);
  assert.equal(assess(['api']).impact.entries[0].action,'edit');
  assert.equal(assess(['web'],'2026-12-17').impact.entries[0].action,'edit');
  notes.observations[0].applies = false;
  assert.equal(assess().impact.entries[0].action,'edit');
  notes.observations[0].source.sha256 = '0'.repeat(64);
  const stale = assess();
  assert.equal(stale.annotations[0].applicability,'unknown');
  assert.ok(stale.impact.gaps.some(g => /観測/.test(g)));
  assert.ok(stale.impact.entries.some(e => has(e,ids.requirement)));
});

test('compare annotation adoption, expiry and unaffected links without elevating candidates', t => {
  const { dir, get, put, locator, json, ok, run } = fixture(t);
  const profile = get('projects.json');
  cpSync(join(dir,'web'),join(dir,'prior'),{ recursive:true });
  profile.projects[1].root = 'prior';
  put('before.json', profile);
  const notes = get('decisions/annotations.json');
  const rule = get('web/rule.json');
  rule.note = `[governed_by orders/adr/${ids.placement}@1]`;
  put('web/rule.json',rule);
  const args = [...explain,'--before','before.json','--before-annotations','decisions/annotations.json'];
  const stale = json(...args,...annotations);
  assert.equal(stale.annotations.length,4);
  assert.equal(stale.comparison.annotations.length,1);
  assert.equal(stale.comparison.annotations[0].previous.subject.namespace,'web');
  const note = notes.annotations[2];
  note.standing = 'recorded';
  note.source = locator('web','rule.json',rule.note);
  put('revised.json',notes);
  const after = [...args,'--annotations','revised.json'];
  const changes = json(...after).comparison.annotations;
  assert.equal(changes.length,1);
  assert.equal(changes[0].previous.standing,'proposed');
  assert.equal(changes[0].current.standing,'recorded');
  assert.match(ok(...after,'--format','markdown'),/候補.*原文に記載/);
  assert.equal(run(...explain,'--before-annotations','revised.json').status,2);
});

test('an expiring reason leaves other bases visible. An alternative alone never proves fulfillment', t => {
  const { get, put, plan, json, locator, run } = fixture(t);
  const rule = get('web/rule.json');
  const adr = get('decisions/ref.json');
  const subject = get('decisions/change-helper.json').deltas[0].subject;
  const basis = { namespace:'orders',kind:'contract',artifact_id:ids.contract,observed_revision:1 };
  rule.upstream_refs = [basis];
  const alternatives = ['order__line-items--contract','order__summary--contract'].map(artifact_id => ({ ...basis,artifact_id }));
  rule.related_spec_refs = alternatives;
  rule.note = alternatives.map(a => '[alternative_to orders/contract/'+a.artifact_id+'@1]').join(' ');
  put('web/rule.json',rule);
  const rows = get('shared/records.json');
  rows[2].constraint_refs = [];
  rows.push(...alternatives.map(a => ({ kind:a.kind,artifact_id:a.artifact_id,revision:1,status:'active',applies_to:['web'] })));
  put('shared/records.json',rows);
  const notes = alternatives.map((basis,i) => ({ subject,basis,via:'related',meaning:'alternative_to',standing:'recorded',
    source:locator('web','rule.json',rule.note.split('] ')[i].replace(/\]$/u,'')+']') }));
  put('notes.json',{contract:'ask.decision-annotations@0.2.0',annotations:notes});
  const args = [...plan({subject:adr,operation:'remove'}),'--annotations','notes.json'];
  const {impact,query_fingerprint} = json(...args);
  assert.ok(impact.entries.some(e => has(e,ids.contract) && e.action === 'keep'));
  assert.equal(impact.entries.filter(e => /代替案/.test(e.reason) && e.action === 'inspect').length,2);
  const target = impact.entries.find(e => has(e,ids.boundary,'web'));
  assert.notEqual(target.action,'retire_candidate');
  target.action = 'retire_candidate';
  put('review.json',{impact,query_fingerprint});
  assert.equal(run(...args,'--evaluation','review.json').status,2);
});

test('a conditional dependency cannot authorize its downstream consumer while evidence is missing or excluded', t => {
  const { get, put, plan, json, locator } = fixture(t);
  const rule = get('web/rule.json');
  rule.note = `[governed_by orders/adr/${ids.placement}@1]`;
  put('web/rule.json',rule);
  const subject = get('decisions/change-helper.json').deltas[0].subject;
  const records = get('shared/records.json');
  records.push({kind:'implementation_constraint', artifact_id:'order__display--implementation-constraint', status:'accepted', revision:1, applies_to:['web'],
    authority:'表示責任者', constraint_refs:[subject]});
  put('shared/records.json',records);
  const basis = get('decisions/ref.json');
  const condition = {namespace:'orders',kind:'domain_rule',artifact_id:ids.rounding,observed_revision:1};
  const notes = {contract:'ask.decision-annotations@0.2.0', annotations:[{
    subject, basis, via:'constraint', standing:'recorded', meaning:'governed_by', when_all:[condition],
    source:locator('web','rule.json',rule.note),
  }]};
  for (const fact of [undefined,false,true]) {
    if (fact !== undefined) notes.observations = [{subject:condition,applies:fact,source:locator('orders','records.json',records[4].title)}];
    put('notes.json',notes);
    const entries = json(...plan(),'--annotations','notes.json').impact.entries;
    const consumer = entries.find(e => has(e,'order__display--implementation-constraint'));
    assert.equal(consumer.action,fact ? 'reconsider' : 'inspect');
    assert.equal(consumer.decision_by, fact ? '表示責任者' : undefined);
    assert.equal(entries.find(e => has(e,ids.contract)).action,'keep');
  }
});

test('explicit retirement evidence can only suggest retirement for a detached subject with all five clearances', t => {
  const { dir, get, put, json, plan, locator, run } = fixture(t);
  const checks = ['basis','consumers','compatibility','retention','migration'];
  const notes = checks.map(c => '[clear ' + c + ']');
  const doc = { kind:'adr', artifact_id:'order__historical-pricing--adr',revision:1,status:'accepted',authority:'設計者',note:notes.join(' ') };
  const profile = get('projects.json');
  profile.projects = [{ namespace:'orders',root:'shared',records:['isolated.json'] }];
  put('projects.json',profile);
  put('shared/isolated.json',doc);
  const args = plan({ operation:'remove', subject:{...get('decisions/ref.json'),artifact_id:'order__historical-pricing--adr'}, targets:undefined });
  const { query_fingerprint, impact } = json(...args);
  impact.entries[0].action = 'retire_candidate';
  const retirement = checks.map((check,i) => ({ check, source:locator('orders','isolated.json',notes[i]) }));
  const review = { query_fingerprint, impact, retirement };
  put('review.json',review);
  assert.equal(json(...args,'--evaluation','review.json').impact.entries[0].action,'retire_candidate');
  assert.deepEqual(read(join(dir,'shared/isolated.json')),doc);
  retirement.pop();
  put('review.json',review);
  assert.equal(run(...args,'--evaluation','review.json').status,2);
});

test('conflicting implementation and test evidence is reproducible on isolated copies of the trusted example', t => {
  const {dir} = fixture(t);
  const cwd = join(dir,'web');
  const sample = {total:105,price:112,discount:5};
  const run = (...args) => spawnSync(process.execPath,args,{ cwd,encoding:'utf8',env:{},timeout:15000 });
  const probe = (passed,amount) => {
    const tests = run('--test','--test-reporter=tap','boundary.test.mjs');
    assert.equal(tests.status,passed === 2 ? 0 : 1,tests.stdout);
    assert.match(tests.stdout,new RegExp('# pass '+passed+'\\b'));
    if (passed === 1) assert.match(tests.stdout,/not ok \d+ - 表示専用モジュールに静的な import はない/);
    const display = run('--input-type=module','-e',
      "import {display} from './order.mjs'; console.log(display("+JSON.stringify(sample)+'));');
    assert.equal(display.status,0,display.stderr);
    assert.equal(Number(display.stdout),amount);
  };
  probe(2,105);
  writeFileSync(join(cwd,'order.mjs'),'export const display = r => r.price === undefined ? r.total : r.price-r.discount;');
  probe(2,107);
  writeFileSync(join(cwd,'read.mjs'),'export const readTotal = r => r.total;');
  writeFileSync(join(cwd,'order.mjs'),"import {readTotal} from './read.mjs';\nexport const display = r => readTotal(r);");
  probe(1,105);
});

test('compare sourced interpretations of a single method across bases without granting permission or suppressing checks', t => {
  const { get, put, ok, run, locator } = fixture(t);
  const args = [...change('design'), ...change('business'), ...annotations];
  const [design,business] = JSON.parse(ok(...args)).cases;
  const first = design.impact.entries[0];
  const requirement = design.impact.entries.find(e => has(e,ids.requirement));
  const source = get('decisions/annotations.json').annotations[1].source;
  const question = '金額計算をAPIに集約する必要があるか';
  first.assessments = [
    { question, against:first.subject, source, necessity:'specified', binding:'binding',
      explanation:'採択中の方式を設計で指定している' },
    { question, against:requirement.subject, source:locator('orders','records.json','表示額と注文確定額が一致する'),
      necessity:'not_specified', binding:'binding', explanation:'金額の一致だけを求めている' },
  ];
  first.recheck = [];
  const save = (id,{ query_fingerprint, impact }) => put(id,{ query_fingerprint, impact });
  save('a.json',design);
  save('b.json',business);
  const options = ['--evaluation','b.json','--evaluation','a.json'];
  const result = JSON.parse(ok(...args,...options));
  assert.equal(result.cases[0].impact.entries[0].assessments.length,2);
  assert.ok(result.cases[0].impact.entries[0].recheck.length);
  assert.equal(result.cases[1].impact.entries[0].assessments.length,0);
  for (const format of ['markdown','html']) {
    const out = ok(...args,...options,'--format',format);
    assert.match(out,/方式の指定あり/);
    assert.match(out,/方式の指定なし/);
  }
  assert.equal(run(...args,...options,'--evaluation','a.json').status,2);
  const delta = get('decisions/change-design.json');
  delta.deltas[0].description += '　条件を変更';
  put('decisions/change-design.json',delta);
  assert.equal(run(...args,...options).status,2);
});

function observedCase(t) {
  const f = fixture(t);
  const observations = f.get('decisions/observations.json');
  const plan = f.get('decisions/change-business.json');
  plan.deltas[0].aspect = 'implementation';
  function save() {
    f.put('plan.json',plan);
    f.put('observations.json',observations);
    return ['--change','plan.json','--observations','observations.json'];
  }
  return { ...f, observations, check:observations.checks[0], plan, save };
}

test('an independently observed 105/107 discrepancy survives an implementation claim and its absence stays unknown', t => {
  const { save, json, ok, plan, check, run } = observedCase(t);
  const args = save();
  const noProof = json(...args.slice(0,2));
  assert.equal(noProof.impact.entries[0].decision,'unresolved');
  const result = json(...args);
  assert.equal(result.effects[0].finding,'repair');
  assert.equal(result.effects[0].contradicts_claim,true);
  assert.equal(result.impact.entries[0].decision,'no_new_decision');
  assert.equal(result.impact.entries[0].action,'inspect');
  assert.match(result.impact.gaps.join(),/integration/);
  const md = ok(...args,'--format','markdown');
  for (const word of ['105','107','web','修正','fixture:order-107/web-display']) assert.ok(md.includes(word));
  plan.deltas[0].description = '文言だけを変更する';
  for (const [field,ref,reason] of [
    ['request_ref','request:変更後は概算を許したい','条件の改訂'],
    ['premise_ref','policy:注文時に金額が未確定','変化した前提'],
  ]) {
    check[field] = ref;
    const changed = json(...save());
    assert.equal(changed.effects[0].finding,'repair');
    const entry = changed.impact.entries[0];
    assert.equal(entry.action,'reconsider');
    assert.equal(entry.decision_by,'商品責任者');
    assert.notEqual(changed.query_fingerprint,result.query_fingerprint);
    for (const format of ['markdown','html']) {
      const report = ok(...args,'--format',format);
      for (const word of ['実装を修正',reason,ref,check.evidence_ref,'商品責任者']) assert.ok(report.includes(word),word);
    }
    delete check[field];
  }
  check.after = check.expected;
  check.premise_ref = 'policy:注文時に金額が未確定';
  const unchanged = json(...save());
  assert.equal(unchanged.effects[0].finding,'premise');
  assert.equal(unchanged.impact.entries[0].action,'reconsider');
  delete check.premise_ref;
  check.request_ref = 'request:概算を許す条件';
  assert.equal(json(...save()).effects[0].finding,'reconsider');
  plan.case_id = 'different';
  assert.equal(run(...save()).status,2);
});

test('a real zero-value regression passes the sample tests and is routed to repair, a helper alone stays clear', t => {
  const { dir, save, json, check, observations, plan, get } = observedCase(t);
  const cwd = join(dir,'web');
  function probe() {
    const p = spawnSync(process.execPath,['--input-type=module','-e',
      "import {display} from './order.mjs'; console.log(JSON.stringify(display({total:0})));"],{cwd,encoding:'utf8',env:{}});
    assert.equal(p.status,0,p.stderr);
    return JSON.parse(p.stdout);
  }
  check.input = { total:0 };
  check.before = probe();
  check.expected = 0;
  function result(source) {
    writeFileSync(join(cwd,'order.mjs'),source);
    const old = spawnSync(process.execPath,['--test','boundary.test.mjs'],{cwd,encoding:'utf8',env:{}});
    assert.equal(old.status,0,old.stdout);
    check.after = probe();
    observations.source_fingerprint = plan.source_fingerprint = build(get('projects.json'),dir,{asOf:date}).source_fingerprint;
    return json(...save());
  }
  const zero = result("export const display = r => r.total || '—';");
  assert.equal(zero.effects[0].after,'—');
  assert.equal(zero.effects[0].finding,'repair');
  assert.equal(zero.impact.entries[0].decision,'no_new_decision');
  const helper = result('const read = r => r.total; export const display = r => read(r);');
  assert.equal(helper.effects[0].finding,'unchanged');
  assert.equal(helper.effects[0].consumer,'web');
  assert.equal(helper.impact.entries[0].action,'keep');
});

test('a new restriction affects only the added scope and stale or unregistered evidence cannot change the original decision', t => {
  const { save, json, check, observations, plan, get, put, locator, dir } = observedCase(t);
  const records = get('shared/records.json');
  const row = records.find(r => r.kind === 'requirement');
  row.applies_to.push('personal');
  row.title = '個人端末で入力を保持する';
  row.owner = '別担当';
  put('shared/records.json',records);
  observations.source_fingerprint = plan.source_fingerprint = build(get('projects.json'),dir,{asOf:date}).source_fingerprint;
  Object.assign(check,{source:locator('orders','records.json',row.title),consumer:'personal',aspect:'discard',
    input:'下書き',before:'保持',expected:'保持',after:'保持'});
  observations.checks.push({...check,consumer:'shared',after:'削除',premise_ref:'policy:shared-no-storage'});
  const result = json(...save());
  assert.deepEqual(result.effects.map(e=>e.finding),['unchanged','scope_extension']);
  assert.equal(result.effects[1].consumer,'shared');
  assert.doesNotMatch(result.effects[1].summary,/実装を修正/);
  assert.equal(result.impact.entries[0].decision_by,undefined);
  assert.equal(result.impact.entries[0].action,'keep');
  assert.equal(result.impact.entries[0].decision,'no_new_decision');
  assert.match(result.impact.gaps.join(),/shared/);
  assert.ok(result.active.some(id=>id.includes(ids.requirement)));
  check.subject.observed_revision--;
  const stale = json(...save());
  assert.equal(stale.effects[0].finding,'stale');
  assert.equal(stale.impact.entries[0].decision,'unresolved');
  delete check.subject;
  delete check.source;
  check.candidate = '保存の対象外となる端末';
  assert.equal(json(...save()).effects[0].finding,'candidate');
});

test('an old consumer observation cannot erase an active request for a decision in either input order',t=>{
  const {save,json,check,observations}=observedCase(t);
  const stale={...structuredClone(check),consumer:'api'};
  stale.subject.observed_revision--;
  check.request_ref='request:概算の許可';
  for(const checks of [[check,stale],[stale,check]]){
    observations.checks=checks;
    const result=json(...save());
    assert.equal(result.effects.find(e=>e.finding==='stale').contradicts_claim,false);
    const entry=result.impact.entries[0];
    assert.equal(entry.decision,'required');
    assert.equal(entry.decision_by,'商品責任者');
    assert.match(entry.reason,/概算の許可/);
    assert.match(entry.gaps.join(),/api/);
  }
});

test('observations can coalesce identical impacts while keeping separate proposed changes',t=>{
  const {save,json,check,plan,ok}=observedCase(t);
  check.request_ref='request:概算';
  const delta=plan.deltas[0];
  plan.deltas=[{...delta,aspect:'rule',description:'概算を許す条件'},{...delta,aspect:'boundary',description:'計算責任を画面側へ'}];
  const result=json(...save());
  assert.equal(result.change.deltas.length,2);
  assert.ok(result.impact.entries.some(e=>e.decision_by==='商品責任者'));
  for(const format of ['markdown','html'])assert.match(ok(...save(),'--format',format),/request:概算/);
});
