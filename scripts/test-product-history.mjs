import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { proposeDecisions } from '../skills/traceability-visualization/references/decision-proposal.mjs';
import { productHistory } from './product-history.mjs';

const periods = ['2027-01-10','2027-01-20','2027-01-30'];
const topic = {topic_id:'draft',revision:1,state:'waiting',blocks:['save','restore','ui'],
  ready_on:'2027-01-01',holds:[{from:'2027-01-02',until:'2027-01-05'}],reason_code:'specialist'};
function observation(as_of, covered, size, topics = [topic]) {
  const activities = Array.from({length:size},(_,i)=>'a'+i);
  return {as_of,recorded_on:as_of, revision:1,scope:'web',source_revision:2,activities,
    model:activities.slice(0,covered).map(id=>({id,observed_revision:2,evidence_ref:'spec-'+id,check_ref:'test-'+id})),
    topics, decisions:[], change:{ref:'pr-42',role:'technical',handoff:'found'}};
}
const snapshots = periods.map((date,i)=>observation(date, [8,9,9][i],[10,10,12][i]));
const history = (records=snapshots,dates=periods,as_of=dates.at(-1)) => productHistory({
  contract:'ask.product-snapshots@1.0.0',evidence_kind:'synthetic', periods:dates,
  products:[{product_id:'orders',joined:dates[0],snapshots:records}]
}, {as_of,allow:['orders']}).products[0].series;

test('business inventory is independent of model membership; new scope and carry-over are split', () => {
  const [first,middle,last] = history();
  assert.deepEqual([first,middle,last].map(row=>row.coverage.current),[8,9,9]);
  assert.equal(last.coverage.total,12);
  assert.deepEqual(last.coverage.retained,{current:9,total:10});
  assert.deepEqual(last.coverage.added,{current:0,total:2});
  assert.equal(first.waiting,1);
  assert.equal(first.blocked_work,3);
  assert.equal(first.topics[0].waiting_days,6);
  assert.deepEqual(first.changes.opened,['draft']);
  assert.deepEqual(last.changes.continued,['draft']);
  assert.equal(last.topics[0].since,periods[0]);
});

// @trace {"kind":"specification","artifact_id":"evaluation__outcome--specification","observed_revision":1,"item_id":"outcome","check_kind":"unit"}
test('wait periods exclude holds; drift persists across nine observations without multiplying new findings', () => {
  const dates = Array.from({length:9},(_,i)=>'2027-01-'+(10+i));
  const data = dates.map(date=>observation(date,1,1,[topic,{...topic,topic_id:'other',blocks:['ui']},
    {topic_id:'planned',revision:1,state:'deferred',review_on:'2027-03-01',blocks:[]}]));
  for(const snapshot of data) snapshot.model[0].observed_revision = 1;
  const rows = history(data,dates);
  assert.equal(rows.at(-1).waiting,2);
  assert.equal(rows.at(-1).blocked_work,3);
  assert.equal(rows.at(-1).topics.find(t=>t.topic_id==='planned').waiting_days,null);
  assert.equal(rows.at(-1).coverage.current,0);
  assert.equal(rows.at(-1).coverage.stale[0].since,dates[0]);
  assert.equal(rows.reduce((n,r)=>n+r.coverage.new_stale.length,0),1);
  data[1].model = null;
  const gap = history(data,dates);
  assert.equal(gap[1].coverage,null);
  assert.deepEqual(gap[2].coverage.new_stale,[]);
  assert.equal(gap[2].coverage.retained,null);
  data[0].topics[0] = {...topic,blocks:null};
  const partial = history(data,dates)[0];
  assert.equal(partial.status,'partial');
  assert.equal(partial.blocked_work,null);
  assert.equal(partial.waiting,2);
});

test('decision, reflection, approval gaps and explicit reopenings keep separate states', () => {
  const rows = structuredClone(snapshots);
  rows[1].topics[0] = {...topic,revision:2,state:'decided',blocks:[]};
  rows[1].decisions = [{topic_id:'draft',revision:2,decision:'decided',reflection:'proposed',
    implementation:'unknown',verification:'unknown',evidence_ref:'decision:draft@2'}];
  rows[2].topics[0] = {...topic,revision:3,state:'reopened'};
  const series = history(rows);
  assert.equal(series[1].topics[0].stage,'pending_reflection');
  assert.equal(series[1].waiting,0);
  assert.deepEqual(series[1].changes.resolved,['draft']);
  assert.deepEqual(series[2].changes.reopened,['draft']);
  rows[1].decisions[0].decision='waiting';
  rows[1].decisions[0].implementation='implemented';
  assert.equal(history(rows)[1].topics[0].stage,'approval_unknown');
  rows[1].decisions[0].revision=1;
  assert.throws(()=>history(rows),/revision/);
});

test('topic and proposal examples carry versioned evidence but no source text or person fields', () => {
  const root = fileURLToPath(new URL('../skills/traceability-visualization/references/example/',import.meta.url));
  const topics = root+'topics/draft-restore.json', dir = root+'decisions/draft/';
  const source = JSON.parse(readFileSync(topics));
  const row = observation(periods[0],1,1,[source]);
  row.decisions = proposeDecisions({profile:dir+'projects.json',topics,decisions:dir+'decisions.json',asOf:source.at}).entries;
  const [observed] = history([row]);
  assert.equal(observed.topics[0].stage,'pending_reflection');
  assert.equal(observed.topics[0].evidence_ref,source.evidence_refs[0]);
  assert.doesNotMatch(JSON.stringify(observed),/decider|statement|proposer|question/);
  source.history.push({revision:source.revision,state:source.state,at:source.at,evidence_refs:source.evidence_refs});
  source.revision++;
  assert.equal(history([row])[0].topics[0].decision_revision,2);
  row.decisions[0].evidence_ref='another@1';
  const unmatched = history([row])[0].topics[0];
  assert.equal(unmatched.stage,'unconfirmed');
  assert.equal(unmatched.evidence_ref,null);
  source.at = '2027-02-01';
  assert.throws(()=>history([row]),/future/);
});

test('as-of correction preserves earlier observations; gaps, excluded materials and zero differ', () => {
  const newer = {...snapshots[1],revision:2,recorded_on:periods[2],topics:[{...topic,revision:2,state:'withdrawn',blocks:[]}]};
  const data = [snapshots[0],snapshots[1],newer];
  assert.equal(history(data,periods,periods[1])[1].waiting,1);
  const rows = history(data);
  assert.equal(rows[1].waiting,0);
  assert.equal(rows[1].revision,2);
  assert.equal(rows[2].status,'missing');
  assert.equal(rows[2].waiting,null);
  assert.throws(()=>history([...snapshots,snapshots[0]]),/duplicate/);
  const example = structuredClone(snapshots);
  example[0].model[0].lifetime='training';
  assert.equal(history(example)[0].coverage.current,7);
  example[0].topics=null;
  assert.equal(history(example)[0].waiting,null);
  assert.deepEqual(history(),history());
});

test('missing usage, accepted risk, declining an option and a fresh review stay distinct', () => {
  const records = structuredClone(snapshots);
  const last = records.at(-1);
  last.operation = {phase:'retiring',impact:'operations',remaining_days:5};
  last.topics = [{...topic,revision:2,state:'decided',blocks:[],review_on:periods[2]},
    {topic_id:'extra',revision:1,state:'decided'}, {topic_id:'new-rule',revision:1,state:'reopened'}];
  last.decisions = [
    {topic_id:'draft',revision:2,decision:'decided',disposition:'risk_accepted',reflection:'not_required',evidence_ref:'risk@2'},
    {topic_id:'extra',revision:1,decision:'decided',disposition:'declined',reflection:'not_required',evidence_ref:'scope@1'}
  ];
  last.model[0].status = 'broken';
  last.model[1].check_ref = null;
  const row = history(records).at(-1);
  assert.equal(row.operation.usage,'unknown');
  assert.equal(row.waiting,0);
  assert.deepEqual(row.topics.map(t=>[t.stage,t.disposition,t.review_due]),[
    ['decided','risk_accepted',true],['decided','declined',false],['reopened',null,false]]);
  assert.deepEqual(row.coverage.broken,['a0']);
  assert.deepEqual(row.coverage.unknown,['a1']);
  assert.equal(row.coverage.links[0].check_ref,'test-a2');
  last.decisions[0].decision = 'waiting';
  assert.equal(history(records).at(-1).topics[0].disposition,null);
});
