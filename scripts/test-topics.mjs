import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { queryTopics } from '../skills/traceability-visualization/references/context-query.mjs';
import { readTopics } from '../skills/traceability-visualization/references/topics.mjs';

const base = resolve(import.meta.dirname, '../skills/traceability-visualization/references');
const example = join(base,'example');
const topics = join(example,'topics');
const day = '2026-12-16';
const read = file => JSON.parse(readFileSync(file));
const ids = result => result.entries.map(e => e.topic_id);

function fixture(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()),'ask-topics-'));
  t.after(() => rmSync(root,{recursive:true, force:true}));
  function put(name, value) {
    const file = join(root,name);
    writeFileSync(file,JSON.stringify(value));
    return file;
  }
  const run = (query, input = topics, ...args) => spawnSync(process.execPath,
    [join(base,'traceability.mjs'),join(example,'projects.json'),'--as-of',day,
      ...(input ? ['--topics',input] : []), ...(query ? ['--context',put('query.json',query)] : []),...args],
    { encoding:'utf8',cwd:root });
  function output(...args) {
    const r = run(...args);
    assert.equal(r.status,0,r.stderr);
    return r.stdout;
  }
  return { root,put,run,output,get:(...args) => JSON.parse(output(...args)) };
}

// @trace {"kind":"specification","artifact_id":"development__topics--specification","observed_revision":1,"item_id":"topics","check_kind":"integration"}
test('a new session recovers only the deferred UI investigation when design starts', t => {
  const { get } = fixture(t);
  const design = { operation:'design',layer:'ui' };
  for (const q of [{ operation:'specification',layer:'storage' },{ ...design,layer:'report' }]) {
    assert.ok(!ids(get(q)).includes('draft-input'));
  }
  const result = get(design);
  assert.deepEqual(ids(result),['draft-input']);
  const [entry] = result.entries;
  assert.equal(entry.classification,'investigate');
  assert.match(entry.question,/2027\/04\//);
  assert.deepEqual(entry.history.map(e => e.state),['new']);
  assert.deepEqual(get(design),result);
});

const topic = name => read(join(topics,name + '.json'));
const order = topic('order-tax');
const restore = topic('draft-restore');
const draft = topic('draft-input');
const checkpoint = { operation:'checkpoint' };

test('an export preserves identity across three links, multiple tickets and page boundaries', t => {
  const {get,put,run} = fixture(t);
  const records = [order,restore,{...draft,tickets:['display-20']}];
  const file = put('export.json',records);
  const first = get({ ticket:'display-20',limit:1 },file);
  const page = get(first.next,file);
  assert.deepEqual([...ids(first),...ids(page)],['draft-input','order-tax']);
  assert.equal(page.next,undefined);
  const [entry] = page.entries;
  assert.deepEqual(entry.links.map(l => l.ref),order.refs);
  assert.equal(entry.classification,'waiting');
  for (const ref of order.refs) {
    assert.deepEqual(ids(get({operation:'review',ref},file)),['order-tax']);
  }
  const owner = {...order,decider:'別の判断者',review_on:day};
  put('export.json',[owner,...records.slice(1)]);
  const changed = get({},file);
  assert.equal(changed.source_fingerprint,first.source_fingerprint);
  assert.notEqual(changed.topic_fingerprint,first.topic_fingerprint);
  const retry = run(first.next,file);
  assert.equal(retry.status,2);
  assert.match(retry.stderr,/再検索/);
});

test('querying progress and connecting a proposal never modifies the trace, results or authority', t => {
  const {get,output,put} = fixture(t);
  const plain = get(null,null);
  const proposal = { namespace:'orders',kind:'user_order',artifact_id:'order__tax-breakdown--user-order',observed_revision:1 };
  const file = put('export.json',{...order,refs:[...order.refs,proposal]});
  const html = input => output(null,input,'--format','html');
  const data = input => JSON.parse(html(input).match(/id="data" type="application\/json">(.+?)<\/script>/u)[1]);
  const base = data(null);
  const attached = data(file);
  assert.equal(base.topics,undefined);
  assert.deepEqual(attached.report,base.report);
  assert.equal(attached.report.source_fingerprint,plain.source_fingerprint);
  assert.deepEqual(get(null,null),plain);
});

test('a spec revision invalidates old links and continuations even when no topic has changed', async t => {
  const {put} = fixture(t);
  const profile = put('projects.json',{projects:[{namespace:'orders',root:'.',records:['spec.json']}]});
  const row = read(join(example,'shared/records.json')).find(r => r.kind === 'specification');
  const spec = put('spec.json',row);
  const file = put('issues.json',[restore,{...order,refs:[order.refs[1]]}]);
  const query = q => queryTopics(profile,file,put('query.json',q),day);
  const {result:before} = await query({limit:1});
  assert.ok(before.next);
  put('spec.json',{...row,revision:3});
  await assert.rejects(query(before.next),/再検索/);
  const {result:after} = await query(checkpoint);
  assert.equal(before.topic_fingerprint,after.topic_fingerprint);
  assert.notEqual(before.source_fingerprint,after.source_fingerprint);
  assert.equal(after.entries[0].links[0].key,undefined);
  assert.deepEqual(after.entries[0].gaps,['stale_ref']);
  assert.equal(after.entries[0].classification,'review');
  const {result:overlap} = await queryTopics(profile,spec,undefined,day);
  assert.equal(overlap.problems[0].code,'forbidden');
});

test('a C4 link needs the original model and a current element, and a future answer cannot unlock work', t => {
  const {put,get} = fixture(t);
  const snapshot = {roots:new Map([['web','.']]),trace:{as_of:day,projects:[{namespace:'web',state:'available'}]}};
  const ref = {namespace:'web',model:'one.json',kind:'container',artifact_id:'order__checkout--container'};
  const input = put('topics.json',{...order,refs:[ref]});
  const link = (model,classification) => readTopics(input,snapshot,{architecture:[
    {ref:{...ref,model},classification,source:{path:model,pointer:'/elements/0'}},
  ]}).entries[0].links[0];
  assert.equal(link('two.json','background').gap,'broken_ref');
  assert.equal(link('one.json','unknown').gap,'c4_unconfirmed');
  assert.equal(link('one.json','background').source.pointer,'/elements/0');
  const future = put('later.json',[draft,{...restore,at:'2026-12-17'}]);
  const result = get({operation:'design',layer:'ui'},future);
  assert.deepEqual(result.problems.map(p => p.code),['future']);
  assert.deepEqual(result.entries.map(e => e.classification),['review']);
  assert.deepEqual(result.entries[0].gaps,['missing_topic']);
  assert.deepEqual(result.entries[0].waiting_for,['draft-restore']);
});

test('changing a binding path or layer excludes unrelated projects, even with identical filenames', t => {
  const {get,put} = fixture(t);
  const link = {namespace:'web',kind:'architecture_constraint',
    artifact_id:'order__price-calculation--architecture-constraint',item_id:'imports',observed_revision:2};
  const file = put('issues.json',[{...order,refs:[link]}]);
  const q = {operation:'implementation',namespace:'web',path:'order.mjs',layer:'presentation'};
  assert.deepEqual(ids(get(q,file)),['order-tax']);
  for (const extra of [{namespace:'api'},{layer:'storage'},{path:'other.mjs'}]) {
    assert.deepEqual(ids(get({...q,...extra},file)),[]);
  }
});

test('checkpoints recover unknown owners, overdue items, cycles and bad targets without auto-approval', t => {
  const {get,put} = fixture(t);
  const [ref] = order.refs;
  const input = put('checkpoint.json',[
    {...order,decider:undefined,review_on:day},
    {...order,topic_id:'cycle-a',depends_on:['cycle-b']},
    {...order,topic_id:'cycle-b',depends_on:['cycle-a']},
    {...order,topic_id:'missing',refs:[{...ref,artifact_id:'order__not-registered--requirement'}]},
    {...order,topic_id:'denied',refs:[{...ref,namespace:'outside'}]},
    {...order,topic_id:'pending',depends_on:['order-tax']},
    draft,{...restore,related:['gone'],reflection:'not_needed'},
  ]);
  const result = get(checkpoint,input);
  const byId = id => result.entries.find(e => e.topic_id === id);
  assert.deepEqual(byId('order-tax').flags,['unassigned','due']);
  assert.equal(byId('order-tax').state,'waiting');
  assert.ok(byId('draft-input').flags.includes('unlinked'));
  assert.equal(byId('draft-input').classification,'later');
  assert.ok(byId('draft-restore').flags.includes('missing_related'));
  assert.equal(byId('draft-restore').classification,'closed');
  assert.deepEqual(byId('draft-input').waiting_for,[]);
  assert.deepEqual(byId('cycle-a').gaps,['cycle']);
  assert.deepEqual(byId('cycle-b').gaps,['cycle']);
  assert.deepEqual(byId('missing').gaps,['broken_ref']);
  assert.deepEqual(byId('denied').gaps,['forbidden']);
  const [waiting] = get({topic_id:'pending'},input).entries;
  assert.equal(waiting.classification,'later');
  assert.deepEqual(waiting.waiting_for,['order-tax']);
  const complete = {operation:'completion',completed:'order-tax'};
  assert.deepEqual(ids(get(complete,input)),[]);
  const done = {...order,state:'decided',evidence_refs:['decision:amount@2']};
  const middle = {...restore,reflection:'recorded',depends_on:['order-tax']};
  const after = get(complete,put('complete.json',[done,middle,
    {...draft,resume:undefined,state:'investigating'}, {...draft,topic_id:'design-only'}]));
  assert.deepEqual(ids(after),['draft-input']);
  assert.equal(after.entries[0].classification,'investigate');
});

test('competing copies, broken history and invalid state transitions never silently become decisions', t => {
  const {get,put,root} = fixture(t);
  const records = [
    order,{...order,reason:'concurrent edit'},
    {...draft,topic_id:'rollback',revision:1},
    {...restore,topic_id:'unsupported',evidence_refs:[]},
    {...restore,topic_id:'withdraw',state:'withdrawn',reflection:undefined,reason:'   '},
    {...draft,topic_id:'bad-defer',review_on:undefined},
    {...order,topic_id:'private',raw_prompt:'never-emit'},
    {...restore,topic_id:'reopened',revision:3,state:'reopened',reflection:undefined,
      history:[...restore.history,{revision:2,at:day,state:'decided',reason:'根拠あり',evidence_refs:['decision:draft@2']}]},
  ];
  const result = get(null,put('export.json',records));
  assert.deepEqual(ids(result),['reopened']);
  assert.equal(result.total,null);
  assert.deepEqual(result.entries[0].history.map(e => e.state),['new','decided']);
  assert.deepEqual(result.problems.map(p => p.code),['conflict','revision','invalid','invalid','invalid','invalid']);
  assert.doesNotMatch(JSON.stringify(result),/never-emit/);
  const {revision,state,reason,at,evidence_refs}=restore;
  const reversed={...restore,revision:3,evidence_refs:['decision:opposite'],reason:'今回は復元しない。',
    history:[...restore.history,{revision,state,reason,at,evidence_refs}]};
  assert.equal(get(null,put('reversed.json',reversed)).problems[0].code,'invalid');
  const previous = put('previous.json',order);
  const old = {...order,...order.history[0],history:[]};
  const current = put('current.json',old);
  const rollback = get(null,current,'--previous-topics',previous);
  assert.deepEqual(rollback.problems.map(p => p.code),['rollback']);
  assert.deepEqual(ids(rollback),[]);
  const absent = get(null,join(root,'absent'));
  assert.equal(absent.total,null);
  assert.equal(absent.problems[0].code,'unavailable');
  const blocked = join(root,'symlink.json');
  symlinkSync(current,blocked);
  const denied = get(null,blocked);
  assert.equal(denied.total,null);
  assert.equal(denied.problems[0].code,'forbidden');
});

test('offline and text views preserve separate outcomes and never evaluate the supplied question', t => {
  const {output,put} = fixture(t);
  const input = put('unsafe.json',[draft,restore,{...order,question:'</script><img src="https://example.invalid/">'},
    {...order,topic_id:'order-confirm',state:'new',question:'他の注文も確認するか'}]);
  const page = output(null,input,'--format','html');
  const md = output(null,input,'--format','markdown');
  for (const field of [order.comparison,order.recommendation,order.tradeoff,order.blocks[0],
    order.can_continue[0],order.counterevidence[0],'決定済みで反映待ち','後で調べる','回答を待つ','今決める']) {
    assert.ok(page.includes(field) && md.includes(field),field);
  }
  assert.doesNotMatch(page,/<img |fetch\(|\.innerHTML/);
  assert.doesNotMatch(md,/<img /);
  assert.match(page,/\\u003c\/script>/);
  assert.match(page,/default-src 'none'/);
});

test('a pending prerequisite still blocks design across an intermediate decision',t=>{
  const {get,put}=fixture(t);
  const path=put('chain.json',[draft,{...draft,topic_id:'preview'},
    {...restore,depends_on:['policy']},{...order,topic_id:'policy'}]);
  const result=get({operation:'design',layer:'ui'},path);
  const [next]=result.entries;
  assert.equal(next.classification,'later');
  assert.deepEqual(next.waiting_for,['draft-restore']);
  assert.deepEqual(result.shared_waits.map(w=>[w.topic_id,w.decider]),[['policy',order.decider]]);
  assert.equal(get({topic_id:'draft-restore'},path).entries[0].classification,'review');
});

test('a pending answer is not a new investigation, while an investigation needs a named investigator',t=>{
  const {get,put}=fixture(t);
  const file=put('pending.json',[restore,{...draft,state:'waiting'},{...order,state:'investigating'}]);
  const [answer]=get({operation:'design',layer:'ui'},file).entries;
  assert.equal(answer.classification,'waiting');
  assert.equal(get({},file).entries.find(e=>e.topic_id===draft.topic_id).classification,'waiting');
  assert.ok(get(checkpoint,file).entries.find(e=>e.topic_id===order.topic_id).flags.includes('unassigned'));
  assert.equal(get(checkpoint,put('empty-blocks.json',{...draft,blocks:[]})).problems[0].code,'invalid');
});

test('one shared prerequisite explains only in-scope work, once across pages, without asking a later question', t => {
  const {get,put,output} = fixture(t);
  const query = {operation:'design',layer:'ui',limit:1};
  const prior = {...restore,state:'waiting',evidence_refs:undefined,reflection:undefined,
    resume:{operation:'review',namespace:'web'},review_on:'2027-01-30'};
  const first = draft;
  const second = {...first,topic_id:'draft-preview',blocks:['プレビューを確定する'],can_continue:['文言を確認する']};
  const file = put('tasks.json',[prior,first,second,
    {...first,topic_id:'other',resume:{operation:'design',layer:'report'},blocks:['帳票の修正']},
    {...first,topic_id:'skipped-draft',state:'decided',reflection:'not_needed',evidence_refs:['decision:skip@2']}]);
  const page = get(query,file);
  const rest = get(page.next,file);
  assert.deepEqual([...ids(page),...ids(rest)],[first.topic_id,second.topic_id]);
  assert.equal(page.entries[0].classification,'later');
  assert.equal(rest.shared_waits,undefined);
  assert.deepEqual(page.shared_waits,[{topic_id:prior.topic_id,revision:prior.revision,scope:prior.scope,kind:prior.kind,state:prior.state,
    decider:prior.decider,resume:prior.resume,review_on:prior.review_on,
    tasks:[first,second].map(({topic_id,blocks,can_continue}) => ({topic_id,blocks,can_continue}))}]);
  for (const format of ['html','markdown']) {
    const text = output(query,file,'--format',format);
    for (const value of [prior.decider,'レビュー / web',prior.review_on,second.blocks[0],second.can_continue[0]]) {
      assert.ok(text.includes(value),value);
    }
    assert.ok(!text.includes(prior.question));
    assert.doesNotMatch(text,/帳票の修正|skipped-draft/);
  }
  const done = {...restore,reason:'今回は対応しない。',reflection:'not_needed'};
  const after = get({operation:'design',layer:'ui'},put('done.json',[done,first,second]));
  assert.deepEqual(ids(after),[first.topic_id,second.topic_id]);
  assert.equal(after.shared_waits,undefined);
  assert.deepEqual(after.entries.map(e => e.classification),['investigate','investigate']);
});

test('regular inspection retrieves a deferred topic with an explicit checkpoint trigger before its due date',t=>{
  const {get,put}=fixture(t);
  const file=put('agenda.json',{...order,state:'deferred',resume:{operation:'checkpoint'}});
  assert.deepEqual(ids(get({operation:'checkpoint'},file)),['order-tax']);
});
