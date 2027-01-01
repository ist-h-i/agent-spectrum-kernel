import assert from 'node:assert/strict';
import test from 'node:test';
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const refs = resolve(import.meta.dirname, '../skills/traceability-visualization/references');
function draft(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(),'draft-')));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  cpSync(join(refs,'example/decisions/draft'),dir,{recursive:true});
  cpSync(join(refs,'example/topics/draft-restore.json'),join(dir,'topic.json'));
  const config = {profile:join(dir,'projects.json'), topics:join(dir,'topic.json'), decisions:join(dir,'decisions.json'), asOf:'2026-12-16'};
  const records = join(dir,'records.json');
  const get = path => JSON.parse(readFileSync(path,'utf8'));
  const put = (path,data) => writeFileSync(path,JSON.stringify(data));
  return {config,records,get,put};
}

test('a scoped delegated selection proposes one change without choosing UI, mutating the source or asserting execution', t => {
  const {config,records,get} = draft(t);
  const before = get(records);
  const run = spawnSync(process.execPath,[join(refs,'decision-proposal.mjs'),config.profile,
    '--topics',config.topics,'--decisions',config.decisions,'--as-of',config.asOf],{encoding:'utf8'});
  assert.equal(run.status,0,run.stderr);
  const {entries} = JSON.parse(run.stdout);
  assert.equal(entries.length,1);
  const [entry] = entries;
  assert.equal(entry.target.item_id,'restore');
  assert.equal(entry.decision,'decided');
  assert.equal(entry.reflection,'proposed');
  assert.deepEqual(entry.example,{input:'2027/04/',expected:'2027/04/'});
  assert.equal(entry.implementation,'unknown');
  assert.equal(entry.verification,'unknown');
  assert.deepEqual(get(records),before);
});

// @trace {"kind":"specification","artifact_id":"development__decision--specification","observed_revision":1,"item_id":"decision","check_kind":"integration"}
test('a historical approval, agreement, unrelated source, future choice or conflicting decision cannot authorize a write', async t => {
  const {config,get,put} = draft(t);
  const {proposeDecisions} = await import('../skills/traceability-visualization/references/decision-proposal.mjs');
  const doc = get(config.decisions);
  const [record] = doc.records;
  for (const [patch,state] of [[{kind:'agreement'},'waiting'],[{kind:'human_confirmed'},'waiting'],
    [{evidence_ref:'generated-test'},'waiting'],[{scope:'申請の提出'},'waiting'],[{decider:'別担当'},'waiting'],
    [{revision:1},'waiting'],[{effective_from:'2027-01-01'},'not_effective']]) {
    put(config.decisions,{...doc,records:[{...record,...patch}]});
    const [entry] = proposeDecisions(config).entries;
    assert.equal(entry.decision,state);
    assert.equal(entry.reflection,'held');
  }
  put(config.decisions,{...doc,records:[]});
  assert.match(proposeDecisions(config).gaps.join(),/draft-restore/);
  put(config.decisions,{...doc,records:[record,{...record,statement:'部分入力は捨てる'}]});
  assert.ok(proposeDecisions(config).entries.every(e=>e.decision==='conflict' && e.reflection==='held'));
  doc.delegations[0].target.observed_revision++;
  put(config.decisions,doc);
  assert.equal(proposeDecisions(config).entries[0].decision,'waiting');
});

test('apply rechecks authority and source, rejects stale snapshots, and verifies the owner transaction before reporting reflection', async t => {
  const {config,get,put,records} = draft(t);
  const {proposeDecisions,applyDecision} = await import('../skills/traceability-visualization/references/decision-proposal.mjs');
  const topic = get(config.topics);
  const target = get(config.decisions).records[0].target;
  put(config.topics,{...topic,refs:[target]});
  const [entry] = proposeDecisions(config).entries;
  const original = get(records);
  const originalBytes = readFileSync(records);
  const mandateBytes = readFileSync(config.decisions);
  let writes = 0;
  const write = delta => {
    const doc = get(records);
    assert.equal(delta.target.observed_revision,doc[0].revision);
    assert.equal(delta.from,doc[0][delta.field]);
    doc[0][delta.field] = delta.to;
    doc[0].revision++;
    put(records,doc);
    writes++;
  };
  assert.throws(()=>applyDecision(config,entry.fingerprint),/書き込み/);
  const source = get(records);
  source[0].title = '別の変更';
  put(records,source);
  assert.throws(()=>applyDecision(config,entry.fingerprint,write),/再確認/);
  writeFileSync(records,originalBytes);
  const mandate = get(config.decisions);
  put(config.decisions,{...mandate,delegations:[]});
  assert.throws(()=>applyDecision(config,entry.fingerprint,write),/再確認/);
  writeFileSync(config.decisions,mandateBytes);
  assert.equal(writes,0);
  assert.throws(()=>applyDecision(config,entry.fingerprint,()=>false),/競合/);
  assert.throws(()=>applyDecision(config,entry.fingerprint,()=>{}),/反映/);
  const result = applyDecision(config,entry.fingerprint,write);
  assert.equal(result.reflection,'reflected');
  assert.deepEqual(get(records)[1],original[1]);
  assert.equal(proposeDecisions(config).entries[0].reflection,'reflected');
  assert.throws(()=>applyDecision(config,entry.fingerprint,write),/再確認/);
  assert.equal(writes,1);
  put(config.topics,{...topic,refs:[target,{...target,observed_revision:3}]});
  assert.equal(proposeDecisions(config).entries[0].reflection,'held');
});

test('current coverage needs no duplicate, superseded branches have a reason, and other work stays open', async t => {
  const {config,records,get,put} = draft(t);
  const {proposeDecisions} = await import('../skills/traceability-visualization/references/decision-proposal.mjs');
  const topic = get(config.topics);
  const branch = {topic_id:'discard',kind:'choice',question:'いつ消すか',origin:'proposal:discard',scope:topic.scope,
    revision:1,state:'new',at:topic.at,reason:'復元をやめる場合の案'};
  topic.replaces = [branch.topic_id];
  const {revision,state,at,reason,evidence_refs}=topic;
  const progress={...topic,revision:3,reason:'担当を交代した',history:[...topic.history,{revision,state,at,reason,evidence_refs}]};
  put(config.topics,[progress,branch,{...branch,topic_id:'screen',question:'どの画面で通知するか'}]);
  const doc = get(config.decisions);
  const [r] = doc.records;
  r.statement = r.from;
  doc.records.push({...r});
  put(config.decisions,doc);
  const report = proposeDecisions(config);
  assert.equal(report.entries.length,1);
  const [entry] = report.entries;
  assert.equal(entry.reflection,'not_required');
  assert.equal(entry.current.observed_revision,1);
  assert.deepEqual(entry.withdrawals,[{topic_id:'discard',revision:1,reason:topic.reason}]);
  assert.equal(get(config.topics)[2].state,'new');
  const policy={...topic,topic_id:'policy',replaces:undefined,depends_on:['discard']};
  put(config.topics,[topic,branch,policy,{...branch,topic_id:'screen',depends_on:['policy']}]);
  assert.deepEqual(proposeDecisions(config).entries[0].withdrawals,[]);
  const source = get(records);
  source[0].note = '同じ版でも原文が変わった';
  put(records,source);
  const changed = proposeDecisions(config).entries[0];
  assert.equal(changed.reflection,'held');
  assert.equal(changed.withdrawals.length,0);
});

test('only the reflected revision can link implementation and matching execution independently', async t => {
  const {config,get,put,records} = draft(t);
  const {proposeDecisions} = await import('../skills/traceability-visualization/references/decision-proposal.mjs');
  const [selected] = get(config.decisions).records;
  const source = get(records);
  source[0].revision++;
  source[0].title = selected.statement;
  put(records,source);
  const profile = get(config.profile);
  const project = profile.projects[0];
  const target = {...selected.target,observed_revision:2};
  const selector = 'restore partial date';
  const dir = resolve(records,'..');
  const code = join(dir,'restore.mjs');
  writeFileSync(code,'// @ask-implements ' + JSON.stringify(target) + '\nexport const restore = draft => draft.date;\n');
  writeFileSync(join(dir,'restore.test.mjs'),[
    "import assert from 'node:assert/strict';",
    "import test from 'node:test';",
    "import {restore} from './restore.mjs';",
    '// @trace ' + JSON.stringify({...target,target:selected.scope}),
    'test("' + selector + '", () => assert.equal(restore({date:"2027/04/"}),"2027/04/"));',
  ].join('\n'));
  Object.assign(project,{inputs:['restore.mjs'],tests:['restore.test.mjs']});
  put(config.profile,profile);
  const report = proposeDecisions(config);
  const [entry] = report.entries;
  assert.equal(entry.implementation,'linked');
  assert.equal(entry.implementation_refs[0].path,'restore.mjs');
  assert.equal(entry.verification,'unknown');
  const run = spawnSync(process.execPath,['--test','restore.test.mjs'],{cwd:dir,env:{},encoding:'utf8'});
  assert.equal(run.status,0,run.stdout);
  put(join(dir,'result.json'),{namespace:target.namespace,source_fingerprint:report.source_fingerprint,
    run_id:'synthetic',environment:'example',command:'node --test restore.test.mjs',executed_at:config.asOf+'T00:00:00Z',
    results:[{path:'restore.test.mjs',selector,status:'passed'}]});
  project.evidence = ['result.json'];
  put(config.profile,profile);
  assert.equal(proposeDecisions(config).entries[0].verification,'passed');
  writeFileSync(code,'export const restore = () => undefined;');
  const [stale] = proposeDecisions(config).entries;
  assert.equal(stale.implementation,'unknown');
  assert.equal(stale.verification,'stale');
});

test('only an active, supported choice or a completed investigation releases its dependents',async t=>{
  const {config,get,put}=draft(t);
  const {proposeDecisions,applyDecision}=await import('../skills/traceability-visualization/references/decision-proposal.mjs');
  const topic=get(config.topics);
  const item={...topic,depends_on:['policy'],related:['unavailable']};
  const policy={...topic,topic_id:'policy',depends_on:['storage']};
  const storage={...topic,topic_id:'storage'};
  const doc=get(config.decisions);
  const [record]=doc.records;
  const prior={...record,topic_id:'policy'};
  const first={...record,topic_id:'storage'};
  const propose=(...earlier)=>{
    put(config.decisions,{...doc,records:[record,prior,...earlier]});
    return proposeDecisions(config).entries[0];
  };
  put(config.topics,[item,policy,storage]);
  for (const records of [[],[{...first,kind:'agreement'}],[{...first,effective_from:'2027-01-01'}]]) {
    const next=propose(...records);
    assert.equal(next.reflection,'held');
    assert.match(next.gaps.join(),/policy/);
    assert.throws(()=>applyDecision(config,next.fingerprint,()=>assert.fail('no write')),/再確認/);
  }
  assert.equal(propose(first).reflection,'proposed');
  put(config.topics,[item,policy,{...storage,state:'reopened',reflection:undefined,revision:3,
    history:[...storage.history,{revision:2,at:storage.at,state:'decided',reason:'選択',evidence_refs:storage.evidence_refs}]}]);
  assert.equal(propose(first).reflection,'held');
  put(config.topics,[item,policy,{...storage,kind:'investigation',investigator:'技術担当'}]);
  assert.equal(propose().reflection,'proposed');
  put(config.topics,[topic,policy]);
  assert.equal(propose().reflection,'proposed');
});

test('a progress update preserves the date of selection, but reopening cannot revive the old mandate', async t=>{
  const {config,get,put,records}=draft(t);
  const {proposeDecisions}=await import('../skills/traceability-visualization/references/decision-proposal.mjs');
  const topic=get(config.topics);
  const [r]=get(config.decisions).records;
  const rows=get(records);
  rows[0].revision++;
  rows[0].title=r.statement;
  put(records,rows);
  config.asOf='2027-01-02'; // The selection was made before delegation expired.
  const {revision,at,state,reason,evidence_refs}=topic;
  const history=[...topic.history,{revision,at,state,reason,evidence_refs}];
  put(config.topics,{...topic,history,revision:3,at:config.asOf,reason:'正本を確認',reflection:'recorded'});
  const report=proposeDecisions(config);
  assert.deepEqual(report.gaps,[]);
  assert.equal(report.entries[0].reason,reason);
  assert.equal(report.entries[0].reflection,'reflected');
  history.push({revision:3,state:'reopened',at:config.asOf,reason:'適用範囲を再検討'});
  put(config.topics,{...topic,history,revision:4,at:config.asOf});
  assert.equal(proposeDecisions(config).entries[0].reflection,'held');
});

test('only the chosen wording reaches a proposed change and a decision to keep the original never writes',async t=>{
  const {config,get,put}=draft(t);
  const {proposeDecisions}=await import('../skills/traceability-visualization/references/decision-proposal.mjs');
  const doc=get(config.decisions);
  const [r]=doc.records;
  assert.doesNotMatch(proposeDecisions(config).entries[0].to,/翌朝/);
  put(config.decisions,{...doc,records:[{...r,to:r.statement+'。翌朝まで保存する'}]});
  assert.throws(()=>proposeDecisions(config),/未対応の項目 to/);
  r.statement='下書きの入力途中の日付を翌朝もそのまま復元する';
  put(config.decisions,doc);
  assert.equal(proposeDecisions(config).entries[0].to,r.statement);
  const topic={...get(config.topics),reason:'今回は現行のままにする',reflection:'not_needed'};
  put(config.topics,topic);
  assert.equal(proposeDecisions(config).entries[0].reflection,'held');
  r.statement=r.from;
  put(config.decisions,doc);
  const [entry]=proposeDecisions(config).entries;
  assert.deepEqual([entry.decision,entry.reflection,entry.reason],['decided','not_required',topic.reason]);
});

test('taking one of two incompatible selections into the source cannot resolve their conflict or release a write',async t=>{
  const {config,get,put,records}=draft(t);
  const {proposeDecisions,applyDecision}=await import('../skills/traceability-visualization/references/decision-proposal.mjs');
  const {hash}=await import('../skills/traceability-visualization/references/sources.mjs');
  const topic=get(config.topics), doc=get(config.decisions), [r]=doc.records, rows=get(records);
  const other={...topic,topic_id:'no-restore',evidence_refs:['decision:no-restore']};
  const owner=rows[1].authority;
  const child={...topic,topic_id:'submit',evidence_refs:['decision:submit'],depends_on:[topic.topic_id],
    scope:rows[1].applies_to[0],decider:owner};
  put(config.topics,[{...topic,refs:[r.target]},{...other,refs:[r.target]},child]);
  const conflicting={...r,topic_id:other.topic_id,evidence_ref:other.evidence_refs[0],
    statement:'途中までの日付は保存しない',example:{...r.example,expected:''}};
  // Another item changed in the same source file. Only one digest was refreshed.
  rows[1].revision++;
  put(records,rows);
  r.source={...r.source,sha256:hash(readFileSync(records))};
  put(config.decisions,{...doc,records:[r,conflicting]});
  const before=proposeDecisions(config).entries;
  assert.deepEqual(before.map(e=>e.decision),['conflict','conflict']);
  assert.throws(()=>applyDecision(config,before[0].fingerprint,()=>assert.fail('no write')),/再確認/);
  put(config.decisions,{...doc,records:[r,{...conflicting,kind:'agreement'}]});
  assert.equal(proposeDecisions(config).entries[0].reflection,'proposed');
  rows[0].title=r.statement;
  rows[0].revision++;
  put(records,rows);
  const dependent={...r,topic_id:child.topic_id,evidence_ref:child.evidence_refs[0],
    scope:child.scope,decider:owner,delegation_ref:undefined,statement:'提出時には日付の完成を確認する',
    target:{...r.target,artifact_id:rows[1].artifact_id,item_id:rows[1].item_id,observed_revision:rows[1].revision},
    from:rows[1].title,source:{...r.source,anchor:rows[1].title,sha256:hash(readFileSync(records))}};
  put(config.decisions,{...doc,records:[r,conflicting,dependent]});
  const {entries}=proposeDecisions(config);
  assert.deepEqual(entries.map(e=>e.decision),['conflict','conflict','waiting']);
  assert.throws(()=>applyDecision(config,entries[2].fingerprint,()=>assert.fail('no write')),/再確認/);
  conflicting.effective_until='2026-12-18';
  config.asOf='2026-12-18';
  put(config.decisions,{...doc,records:[r,conflicting,dependent]});
  assert.deepEqual(proposeDecisions(config).entries.map(e=>e.reflection),['reflected','held','proposed']);
});
