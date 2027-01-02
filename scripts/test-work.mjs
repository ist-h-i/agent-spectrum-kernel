import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const refs = resolve(import.meta.dirname, '../skills/traceability-visualization/references');
function project(t) {
  const root = mkdtempSync(join(tmpdir(), 'ask-work-'));
  t.after(() => rmSync(root, { recursive:true, force:true }));
  const file = path => join(root,path);
  function run(args, data, success = true) {
    const r = spawnSync(process.execPath, [join(refs, 'work.mjs'), ...args], {
      cwd:root, encoding:'utf8', input:JSON.stringify(data)
    });
    if (!success) return assert.equal(r.status, 1, r.stdout);
    assert.equal(r.status, 0, r.stderr);
    return args.includes('html') ? r.stdout : JSON.parse(r.stdout);
  }
  return { file, run, save:(data, success) => run(['record'],data,success) };
}

// @trace {"kind":"specification","artifact_id":"development__topics--specification","item_id":"topics","observed_revision":2,"check_kind":"integration"}
test('an ordinary change, handoff, human decision and reflection survive distinct sessions', t => {
  const {file,run,save} = project(t);
  const item = {kind:'requirement', artifact_id:'order__summary--requirement', revision:1,
    status:'proposed', title:'Show tax separately'};
  const model = {namespace:'web', kind:item.kind, artifact_id:item.artifact_id, observed_revision:1};
  const activity = {id:'order-27',kind:'implementation',feature:'checkout',models:[model],
    people:[{name:'A',role:'implementation'}],tickets:['github:org/app#27'],evidence_refs:['commit:abc']};
  save(activity,false);
  assert.equal(existsSync(file('.ask')),false);
  run(['init','web']);
  writeFileSync(file('.ask/README.md'),'# Orders\n');
  writeFileSync(file('.ask/models/records.json'),JSON.stringify([item]));
  run(['init','web']);
  assert.equal(save(activity).status,'recorded');
  assert.equal(save(activity).status,'unchanged');
  const initial = run(['wiki']);
  assert.equal(initial.wiki,'.ask/README.md');
  assert.deepEqual(initial.models[0].work_ids,['order-27']);
  assert.deepEqual(initial.work[0].tickets,activity.tickets);
  save({...activity,feature:'unrelated'},false);
  const topic = {topic_id:'tax',revision:1,kind:'choice',question:'Show tax?',origin:'request:27',
    state:'waiting',reason:'Policy unclear',scope:'checkout',decider:'owner',refs:[model],
    resume:{operation:'design',layer:'ui'},blocks:['display'],can_continue:['summary']};
  const change = {feature:'checkout',importance:'high',topic,evidence_refs:['request:27']};
  save(change);
  const resume = layer => run(['resume',JSON.stringify({operation:'design',layer})]).entries;
  assert.equal(resume('api').length,0);
  const [entry] = resume('ui');
  assert.equal(entry.classification,'waiting');
  assert.equal(entry.links[0].gap,undefined);
  const decided = {...topic,revision:2,state:'decided',reason:'Display tax',reflection:'pending'};
  save({...change,topic:decided},false);
  const human = {by:'owner',outcome:'adopt',ref:'decision:tax'};
  save({...change,topic:decided,human:{...human,outcome:'assent'}},false);
  save({...change,topic:{...decided,refs:[{...model,observed_revision:2},model]},human},false);
  save({...change,topic:decided,human});
  assert.equal(resume('ui')[0].classification,'pending_reflection');
  assert.deepEqual(resume('ui')[0].human,human);
  const applied = {...model,observed_revision:2};
  const reflected = {...change,topic:{...decided,revision:3,reflection:'recorded'},human,
    evidence_refs:['spec:tax-2'],models:[applied]};
  save({...reflected,topic:{...reflected.topic,refs:[applied]}},false);
  save({...reflected,models:[{...applied,artifact_id:'order__other--requirement'}]},false);
  writeFileSync(file('.ask/models/records.json'),JSON.stringify([{...item,revision:2}]));
  save(reflected);
  const closed = run(['resume','{}']).entries[0];
  assert.deepEqual(closed.decision_refs,[model]);
  assert.deepEqual(closed.refs,[applied]);
  const wiki = run(['wiki']);
  assert.equal(wiki.work.length,2);
  assert.deepEqual(wiki.topic_base,{total:1,active:[]});
  const [link,decision] = wiki.work;
  assert.equal(link.models[0].match,'different_revision');
  assert.deepEqual(wiki.models[0].work_ids,[decision.id]);
  assert.deepEqual(decision.topic.refs,[model]);
  assert.equal(decision.models[0].match,'same_revision');
  assert.equal(readFileSync(file('.ask/README.md'),'utf8'),'# Orders\n');
  assert.equal(existsSync(file('.ask/cache/model-graph.json')),false);
  assert.equal(resume('ui').length,0);
  const reopened = {...topic,state:'reopened',reason:'Region changed',revision:4};
  save({...change,topic:reopened});
  assert.deepEqual(resume('ui')[0].history.map(h=>h.state),['waiting','decided','decided']);
  assert.equal(JSON.parse(readFileSync(file('.ask/models/records.json')))[0].status,'proposed');
  assert.deepEqual(run(['topics'])[0].history,resume('ui')[0].history);
  assert.equal(readdirSync(file('.ask/issues')).length,2);
  assert.equal(readdirSync(file('.ask/decisions')).length,2);
  const before = readdirSync(file('.ask/history'));
  assert.equal(run(['view','--feature','checkout']).events.length,5);
  assert.deepEqual(readdirSync(file('.ask/history')),before);
  // A follow-up can share the same ticket as unrelated work. Only the ID
  // establishes the link, even after a decision has been reopened.
  save({...activity,id:'tax-check',kind:'verification',topic_id:'tax',summary:'Region needs review'});
  assert.deepEqual(run(['wiki']).topic_base.active.map(t=>t.topic_id),['tax']);
  const html=run(['wiki','--format','html','--emphasis','topics']);
  const data=JSON.parse(html.match(/<script id="data" type="application\/json">(.+)<\/script>/u)[1]);
  assert.doesNotMatch(JSON.stringify(data),/decision:tax|commit:abc|"owner"/);
  const id=data.nodes.findIndex(n=>n.topic_id==='tax');
  assert.ok(id>=0);
  const chain=data.timeline.events.filter(e=>e.topicNode===id);
  assert.deepEqual(chain.map(e=>e.topic?.state??e.kind),['waiting','decided','decided','reopened','verification']);
  assert.deepEqual(chain[2].topic.basis,[model]);
  assert.deepEqual(chain[2].models,[applied]);
});

// @trace {"kind":"specification","artifact_id":"development__impact-map--specification","observed_revision":6,"item_id":"impact-map","check_kind":"integration"}
test('the Wiki map follows the recorded revision and keeps private activity fields out', t => {
  const {file,run,save} = project(t);
  run(['init','web']);
  const ref = {kind:'requirement',artifact_id:'order__summary--requirement'};
  const write = revision=>writeFileSync(file('.ask/models/records.json'),JSON.stringify([
    {...ref,revision,status:'active',title:'Summary </script>'}
  ]));
  write(1);
  writeFileSync(file('.ask/README.md'),'# Orders\n`order__summary--requirement` [#27](https://github.com/org/app/issues/27)');
  save({id:'order',kind:'implementation',feature:'checkout',models:[{...ref,namespace:'web',observed_revision:1}],
    people:[{name:'Private Actor',role:'implementation'}],tickets:['github:org/app#27','github:org/app#28'],evidence_refs:['commit:private']});
  const map = () => {
    const html = run(['wiki','--format','html','--focus','#27']);
    assert.doesNotMatch(html,/Private Actor|commit:private|Summary <\/script>/);
    const {nodes,edges,alerts} = JSON.parse(html.match(/<script id="data" type="application\/json">(.+)<\/script>/u)[1]);
    return {issue:nodes.find(n=>n.kind==='issue'),alerts,traversable:edges.some(e=>!e.stop),
      links:edges.map(e=>nodes[e.a].kind+'-'+nodes[e.b].kind).sort()};
  };
  assert.deepEqual(map().links,['issue-model','issue-model','wiki-issue','wiki-model']);
  // A conflict is evidence for comparison, never another path through the ticket.
  writeFileSync(file('.ask/README.md'),['> [!WARNING]',
    '> **Provider** `order__summary--requirement` [Draft](../draft.md#L7) [Code](../api.js#L4) [History](https://github.com/org/app/issues/27)',
    '> Private Actor','```','> [!WARNING]','> **Not a finding**','```','[Orders](history/order.json)'].join('\n'));
  const warning = map();
  assert.equal(warning.traversable,false);
  assert.deepEqual(warning.alerts.map(a=>[a.title,a.evidence[0].path,a.evidence[1].line]),[['Provider','draft.md',4]]);
  // Only the sources change. A missing observation cannot settle a difference.
  const profile = file('.ask/models/profile.json');
  const config = JSON.parse(readFileSync(profile));
  config.projects[0].inputs=['draft.md','api.js'];
  writeFileSync(profile,JSON.stringify(config));
  writeFileSync(file('draft.md'),'Use North by default, South for fallback.\nDefault: North');
  writeFileSync(file('.ask/README.md'),['>**照合** `North` `South`',
    '> **Primary** `order__summary--requirement`',
    '> [Draft](../draft.md#L1) `Use {} by default`',
    '> [Guide](../draft.md#L2) `Default: {}`',
    '   > [Code](../api.js#L1) `provider={}`',
    ' >[!WARNING]', '>', '  > **照合** [History](https://github.com/org/app/issues/27)'].join('\n'));
  for (const [source,status] of [
    ['provider=north',null],['provider=south','different'],['provider=north-east','unknown'],
    ['fallback_provider=north\nprovider=south','unknown'],['provider=north',null],['provider=south','different']
  ]) {
    writeFileSync(file('api.js'),source);
    const warnings = run(['wiki']).warnings;
    const current=map();
    assert.equal(current.traversable,false);
    assert.deepEqual(warnings.map(w=>w.comparison || w.title),status?[status,'照合']:['照合']);
    assert.deepEqual(current.alerts.map(w=>w.comparison || w.title),warnings.map(w=>w.comparison || w.title));
  }
  writeFileSync(file('.ask/README.md'),'# Orders\n`order__summary--requirement` [#27](https://github.com/org/app/issues/27)');
  write(2);
  const after = map();
  assert.deepEqual(after.links,['wiki-issue','wiki-model']);
  assert.match(after.issue.gaps[0],/版違い/);
  assert.equal(after.alerts[0].category,'version');
  const trend=run(['wiki','--format','html','--period','month']);
  assert.doesNotMatch(trend,/Private Actor|commit:private/);
  const report=JSON.parse(trend.match(/<script id="data" type="application\/json">(.+)<\/script>/u)[1]);
  const [event]=report.timeline.events;
  assert.equal(event.models[0].observed_revision,1);
  assert.deepEqual(event.targets.map(id=>report.nodes[id].alias),['#27','#28']);
  assert.deepEqual(readdirSync(file('.ask/history')),['order.json']);
  // Localizing the warning and controls must preserve its source and scope.
  const english=run(['wiki','--format','html','--lang','en-GB','--period','month']);
  assert.match(english,/<html lang="en-GB">/);
  assert.match(english,/title="Back to overview"/);
  assert.doesNotMatch(english,/Private Actor|commit:private|Summary <\/script>/);
  const translated=JSON.parse(english.match(/<script id="data" type="application\/json">(.+)<\/script>/u)[1]);
  assert.deepEqual(translated.timeline.events[0].targets,event.targets);
  assert.equal(translated.timeline.events[0].people[0].name,'Participant 1');
  assert.equal(translated.nodes.find(n=>n.ref).title,'Summary </script>');
  assert.match(translated.alerts[0].title,/Revision mismatch/);
  assert.deepEqual(translated.alerts[0].evidence.map(e=>e.path),after.alerts[0].evidence.map(e=>e.path));
  // JSON serializes a quantity of 2.0 as 2. Version strings remain distinct.
  const fields=['> [Draft](../draft.md#L1) `value={},`','> [Code](../api.js#L1) `value={},`'];
  writeFileSync(file('.ask/README.md'),['> **照合** 数値 `0.5` `2.0`','> **Ratio**',...fields,
    '> **Compare** Number','> **Version**',...fields].join('\n'));
  writeFileSync(file('draft.md'),'value=2.0,');
  writeFileSync(file('api.js'),`value=${JSON.stringify(2.0)},`);
  assert.deepEqual(run(['wiki']).warnings.map(w=>[w.title,w.comparison]),[['Version','different']]);
  // An old record can still say active after a replacement takes effect.
  writeFileSync(file('.ask/models/records.json'),JSON.stringify([
    {...ref,status:'active',revision:1},
    {...ref,status:'active',revision:1,artifact_id:'order__next--requirement',
      supersedes:[{...ref,namespace:'web',observed_revision:1}]}
  ]));
  writeFileSync(file('.ask/README.md'),['| モデル | 条件 | 処理の流れ | テスト |','|---|---|---|---|',
    '| `order__next--requirement@1` | before | [missing](../missing.js#L1) | [unknown](../unknown.test.js) |',
    '| `order__next--requirement@1` | after | [missing](../missing.js#L1) `Private Actor` | |'].join('\n'));
  const html=run(['wiki','--format','html']);
  const data=JSON.parse(html.match(/<script id="data" type="application\/json">(.+)<\/script>/u)[1]);
  assert.ok(data.alerts.some(a=>a.category==='history'));
  assert.ok(data.edges.some(e=>data.nodes[e.a].alias==='#27' && e.stop));
  assert.deepEqual(data.scenarios,[]);
  assert.doesNotMatch(html,/Private Actor/);
});

test('the portable report keeps roles and person filters without disclosing other participants', t => {
  const {run,save} = project(t);
  run(['init','web']);
  const first = {name:'Private Actor',role:'design'}, second = {name:'Other Actor',role:'review'};
  const activity = {kind:'design',feature:'checkout',importance:'high',evidence_refs:['private-note']};
  save({...activity,id:'one',people:[first,first,{...first,role:'review'},second]});
  save({...activity,id:'two',people:[second]});
  const html = (...args)=>run(['wiki','--format','html',...args]);
  const timeline = page=>JSON.parse(page.match(/<script id="data" type="application\/json">(.+)<\/script>/u)[1]).timeline;
  const page = html();
  assert.doesNotMatch(page,/Private Actor|Other Actor|private-note/);
  const {mode,events} = timeline(page);
  assert.equal(mode,'map');
  assert.deepEqual(events.map(e=>e.people.map(p=>[p.name,p.role])),[
    [['参加者 1','design'],['参加者 1','review'],['参加者 2','review']],[['参加者 2','review']]]);
  const scoped = html('--mode','people','--split','time','--period','hour','--feature','checkout',
    '--person',first.name,'--role','design','--importance','high');
  assert.doesNotMatch(scoped,/Private Actor|Other Actor|private-note/);
  const result = timeline(scoped);
  assert.deepEqual([result.mode,result.split,result.period,result.feature,result.person,result.events.length],
    ['people','time','hour','checkout','参加者 1',1]);
  const named = html('--names','--person',first.name);
  assert.doesNotMatch(named,/Other Actor|private-note/);
  assert.deepEqual(timeline(named).events[0].people,[first,{...first,role:'review'}]);
  run(['wiki','--format','html','--role','not recorded'],undefined,false);
});

test('keep the existing profile, reject unexpected fields and redirects', t => {
  const {file,run,save} = project(t);
  mkdirSync(file('.ask/models'),{recursive:true});
  const profile = '{"projects":[{"namespace":"demo","root":"../.."}]}';
  writeFileSync(file('.ask/models/profile.json'),profile);
  run(['init','demo']);
  assert.equal(readFileSync(file('.ask/models/profile.json'),'utf8'),profile);
  run(['init','other'],undefined,false);
  const row = {kind:'verification',id:'check',evidence_refs:['suite:checkout']};
  save({...row,transcript:'private'},false);
  save({...row,id:'../outside'},false);
  save(row);
  if (process.platform !== 'win32') {
    symlinkSync(file('.ask/models/profile.json'),file('.ask/history/redirect.json'));
    run(['view'],undefined,false);
  }
});

test('factual completion unblocks work without turning a human choice into a fact', t => {
  const {run,save} = project(t);
  run(['init','web']);
  const topic = {topic_id:'status',kind:'investigation',investigator:'AI',revision:1,state:'investigating',
    question:'API returns tax?',reason:'Inspect response',scope:'checkout',origin:'order:27'};
  save({topic,evidence_refs:['order:27']});
  const choice = {...topic,kind:'choice',state:'new',topic_id:'display',question:'Display tax?',depends_on:['status']};
  save({topic:choice,evidence_refs:['order:27']});
  const fact = {...topic,state:'decided',reflection:'not_needed',revision:2,reason:'API returns tax'};
  save({topic:{...fact,topic_id:'display'},evidence_refs:['response:27']},false);
  save({topic:fact,evidence_refs:['response:27']});
  assert.deepEqual(run(['resume','{"operation":"completion","completed":"status"}']).entries.map(t=>t.topic_id),['display']);
  const human = {by:'owner',outcome:'decline',ref:'decision:27'};
  const declined = {topic:{...choice,revision:2,state:'decided',decider:'owner',reflection:'not_needed'},human,evidence_refs:[human.ref]};
  save({...declined,topic:{...declined.topic,reflection:'pending'}},false);
  save(declined);
  assert.equal(run(['topics']).find(t=>t.topic_id==='display').reflection,'not_needed');
  assert.deepEqual(run(['resume','{"topic_id":"display"}']).entries[0].human,human);
});

// @trace {"kind":"specification","artifact_id":"development__wiki--specification","observed_revision":1,"item_id":"wiki","check_kind":"integration"}
test('a choice can precede the first model without retroactively changing its basis', t => {
  const {file,run,save} = project(t);
  run(['init','web']);
  const human = {by:'owner',outcome:'adopt',ref:'decision:1'};
  const topic = {topic_id:'new',kind:'choice',revision:1,state:'decided',question:'Show tax?',
    scope:'checkout',reason:'Show confirmed tax',decider:'owner',origin:'request:1',reflection:'pending'};
  save({topic,human,evidence_refs:[human.ref]});
  const model = {namespace:'web',kind:'requirement',artifact_id:'order__tax--requirement',observed_revision:1};
  writeFileSync(file('.ask/models/records.json'),JSON.stringify([{kind:model.kind,
    artifact_id:model.artifact_id,revision:1,status:'accepted',title:topic.reason}]));
  const applied = {topic:{...topic,revision:2,reflection:'recorded'},human,evidence_refs:['requirement:tax']};
  save(applied,false);
  save({...applied,models:[]},false);
  save({...applied,models:[{...model,observed_revision:2}]},false);
  save({...applied,models:[model]});
  const [entry] = run(['resume','{}']).entries;
  assert.deepEqual(entry.decision_refs,[]);
  assert.deepEqual(entry.links[0].ref,model);
  assert.deepEqual(entry.gaps,[]);
  save({id:'other',kind:'investigation',models:[{...model,namespace:'mobile'}],evidence_refs:['mobile:tax']});
  const {wiki,models,work} = run(['wiki']);
  assert.equal(wiki,null);
  assert.equal(work.find(e=>e.id === 'other').models[0].match,'unknown');
  assert.deepEqual(models[0].work_ids,[work.find(e=>e.topic).id]);
});
