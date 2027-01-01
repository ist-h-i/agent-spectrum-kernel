import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatId, parseId, validateId, validateItem } from './semantic-id.mjs';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

// @trace {"kind":"contract","artifact_id":"development__identity--contract","observed_revision":1,"check_kind":"unit"}
test('semantic-id/1 covers every managed kind, without ambiguous prefixes', () => {
  const types = ['user_order','requirement','spec','adr','domain_rule','architecture_constraint',
    'implementation_constraint','contract','work_package','verification','implementation','compact',
    'evidence','review','release_readiness','scope','claim','person','system','container','component',
    'relationship','scenario','comparison'];
  const kinds = types.map(t => ({spec:'specification',implementation:'implementation-record'})[t] ?? t.replaceAll('_','-'));
  for (const [i, type] of types.entries()) {
    const kind = kinds[i];
    assert.ok(!kinds.some(k => k.startsWith(kind + '-')));
    const parts = {domain:'identity',subject:'oauth2-login',kind,qualifier:'with-redirect'};
    const id = 'identity__oauth2-login--' + kind + '-with-redirect';
    assert.equal(formatId({...parts,kind:type}),id);
    assert.deepEqual(parseId(id),parts);
    assert.equal(validateId(id,type),id);
    assert.throws(() => validateId(id, type === 'spec' ? 'adr' : 'spec'));
  }
  assert.equal(validateId('order__total--specification','specification'),'order__total--specification');
});

test('reject lossy input, suffix counters, malformed delimiters, and sibling kinds', () => {
  const id = 'o__' + 'a'.repeat(88) + '--adr';
  assert.equal(validateId(id),id);
  for (const bad of [null,1,{},'ADR-07',id+'x',' order__price--adr','order__price--adr\n','ORDER__price--adr',
    'order__price--adr-01','order__price--adr-type-12','order__price-2--adr','order__price--adr_thing',
    '注文__price--adr','order__price--adrs','order___price--adr','order--test__price--adr',
    'order__price---adr','order__price--adr-','order__price--adr--other','order__price--ADR']) {
    assert.throws(() => parseId(bad),String(bad));
  }
  for (const bad of ['Upper','a--b','a-1','a@1','0a','a_', 'a ', 'a\n', 'a'.repeat(97)]) assert.throws(() => validateItem(bad));
  assert.equal(validateItem('oauth2-return'),'oauth2-return');
  assert.throws(() => formatId({domain:'order',subject:'user--adr',kind:'requirement'}));
  assert.throws(() => formatId({domain:'order',subject:'user',kind:'adr',qualifier:'7'}));
});

test('only comparison pairs two exact identities, retains edits and does not rewrite references', t => {
  const root = mkdtempSync(join(tmpdir(),'ask-id-'));
  t.after(() => rmSync(root, {recursive:true,force:true}));
  const put = (file, data) => writeFileSync(join(root,file), JSON.stringify(data));
  const ref = name => ({namespace:'cart', kind:'requirement',artifact_id:'cart__'+name+'--requirement',
    item_id:'amount', observed_revision:2});
  const from = ref('price'), to = ref('total');
  const pair = {from, to, reason:'Same accepted amount under a new label'};
  for (const [phase, target] of [['before',from],['after',to]]) {
    put(phase+'.json',{projects:[{namespace:'cart',root:'.',records:[phase+'-records.json']}]});
    put(phase+'-records.json',[
      { kind:target.kind, artifact_id:target.artifact_id, item_id:'amount', revision:2,
        title:phase==='before'?'Price':'Total', status:'accepted' },
      { kind:'specification', artifact_id:'cart__amount--specification',item_id:'match',
        revision:1,status:'accepted',upstream_refs:[target] },
    ]);
  }
  put('ref.json',to);
  const run = (...args) => spawnSync(process.execPath, [
    join(import.meta.dirname,'../skills/traceability-visualization/references/decision-impact.mjs'),
    'after.json','--explain','ref.json',...args],{cwd:root, encoding:'utf8'});
  const flags = ['--before','before.json','--renames','pairs.json'];
  put('pairs.json',[pair]);
  const result = run(...flags);
  assert.equal(result.status,0,result.stderr);
  const {comparison} = JSON.parse(result.stdout);
  assert.deepEqual(comparison.renamed,[{...pair,changed_fields:['title']}]);
  assert.deepEqual(comparison.added,[]);
  assert.deepEqual(comparison.removed,[]);
  assert.ok(comparison.previous.entries.some(e=>e.subject.artifact_id===from.artifact_id));
  assert.match(run(...flags,'--format','markdown').stdout,/改名/);
  assert.match(run(...flags,'--format','html').stdout,/Same accepted amount/);
  assert.equal(run('--renames','pairs.json').status,2);
  for (const pairs of [[pair,pair],[{...pair,reason:''}],[{...pair,to:from}],
    [{...pair,from:{...from,observed_revision:1}}],[{...pair,to:{...to,namespace:'other'}}],
    [{...pair,to:{...to,item_id:'absent'}}],[{...pair,from:{...from,artifact_id:'REQ-01'}}]]) {
    put('pairs.json',pairs);
    assert.equal(run(...flags).status,2);
  }
  put('pairs.json',[pair]);
  for (const [side,other] of [['before',to],['after',from]]) {
    const file = side + '-records.json';
    const original = JSON.parse(readFileSync(join(root,file)));
    const hidden = {...original[0],artifact_id:other.artifact_id};
    for (const extra of [[hidden,hidden],[hidden,{...hidden,item_id:'rate',revision:3}]]) {
      put(file,[...original,...extra]);
      assert.equal(run(...flags).status,2);
    }
    put(file,original);
  }
  put('ref.json',from);
  assert.equal(run().status,2);
});

test('independent creations reuse a matching definition only in its namespace; the integrated graph is checked', t => {
  const root = mkdtempSync(join(tmpdir(),'ask-additions-'));
  t.after(() => rmSync(root, {recursive:true,force:true}));
  const put = (file, data) => writeFileSync(join(root,file), JSON.stringify(data));
  const record = {kind:'requirement',artifact_id:'cart__total--requirement',revision:2,
    title:'Price after discount',status:'accepted'};
  const other = {...record,artifact_id:'cart__subtotal--requirement',title:'Price before discount'};
  put('a.json',[record]);
  put('b.json',[other]);
  put('profile.json',{projects:['a','b'].map(namespace=>({namespace,root:'.',records:[namespace+'.json']}))});
  function check(additions, status) {
    put('proposals.json',additions);
    const run = spawnSync(process.execPath,[join(import.meta.dirname,
      '../skills/traceability-visualization/references/traceability.mjs'),'profile.json','--additions','proposals.json'],
      {cwd:root,encoding:'utf8'});
    assert.equal(run.status,status,run.stderr);
    return JSON.parse(run.stdout);
  }
  const a = {namespace:'a',record};
  const clean = check([a,{...a,namespace:'b'},{...a,namespace:'b'}],0);
  assert.deepEqual(clean.additions.map(d=>d.action),['reuse','add','reuse']);
  assert.equal(clean.records.length,3);
  const conflict = check([{...a,record:{...record,title:'Different'}},
    {...a,record:{...record,artifact_id:'cart__value--requirement'}}],1);
  assert.deepEqual(conflict.additions.map(d=>d.action),['conflict','review']);
  assert.equal(conflict.records.length,2);
  const bad = check([{...a,record:{...other,upstream_refs:[{kind:record.kind,
    artifact_id:record.artifact_id,observed_revision:1}]}}],1);
  assert.ok(bad.issues.some(i=>i.code==='revision'));
});

test('local lifecycle references never discard a different namespace or type', async () => {
  const { inspectLifecycleScenario, inspectTraceabilityScenarioResult } = await import('./validate-repo.mjs');
  const scenarios = kind => JSON.parse(readFileSync(new URL('../docs/fixtures/lifecycle-' + kind + '-chains-v2.json',import.meta.url))).scenarios;
  for (const extra of [{namespace:'external'}, {kind:'specification'}]) {
    const artifact = scenarios('artifact').find(s => s.id === 'work-package-plan-projection');
    const merge = scenarios('traceability')[0];
    assert.deepEqual(inspectLifecycleScenario(artifact),[]);
    assert.deepEqual(inspectTraceabilityScenarioResult(merge).issues,[]);
    Object.assign(artifact.artifacts.flatMap(a => a.upstream_refs).find(r => r?.artifact_id),extra);
    Object.assign(merge.claims[0].evidence_refs[0],extra);
    assert.match(inspectLifecycleScenario(artifact).join(),/local reference/);
    assert.match(inspectTraceabilityScenarioResult(merge).issues.join(),/local reference/);
  }
});
