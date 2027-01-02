import test from 'node:test';
import assert from 'node:assert/strict';
import { view } from '../skills/traceability-visualization/references/work-view.mjs';

const at = day => day + 'T23:59:59.999Z';
const topic = (state,revision) => ({topic_id:'tax',state,revision,decider:'Beth'});
const ada = {name:'Ada',role:'実装'};
const events = [
  {at:at('2026-11-30'),id:'a',topic:topic('waiting',1)},
  {at:at('2026-12-01'),id:'b',feature:'注文',importance:'高',summary:'Discussed with Beth',human:{by:'Beth',outcome:'adopt',ref:'decision-2'},topic:topic('decided',2),people:[ada,ada,{name:'Beth',role:'設計'}]},
  {at:at('2026-12-19'),id:'c',feature:'注文',importance:'低',topic:topic('reopened',3),people:[ada]},
  {at:at('2027-01-01'),id:'d',topic:topic('waiting',4)},
].map(e => ({...e,project:'shop',kind:'change',recorded_at:e.at,evidence_refs:['#1']}));
const graphs = [{project:'shop',recorded_at:at('2026-12-03'),source_digest:'a'.repeat(64),
  models:[{artifact_id:'example'}],dependencies:[],gaps:['missing']}];
const work = {project:'shop',events:events.toReversed(),graphs};
const query = options => JSON.parse(view(work,options));

test('Counts each record once and reconstructs waiting from earlier changes, not current state', () => {
  const report = query({from:'2026-12-01'});
  assert.deepEqual(report.opening_waiting.map(x => x.id),['a']);
  assert.deepEqual(report.periods.map(p => [p.period,p.count,p.waiting]),[['2026-12',2,0],['2027-01',1,1]]);
  assert.equal(report.contributions.length,4);
  assert.equal(report.contributions.at(-1).name,null);
  assert.equal(report.graphs[0].dependencies.length,0);
  assert.deepEqual(query({from:'2027-01-01'}).graphs,[]);
  assert.throws(() => query({to:'2027-02-29'}));
});

// @trace {"kind":"specification","artifact_id":"development__history--specification","item_id":"history","observed_revision":1,"check_kind":"integration"}
test('Keeps activity at the recorded importance, excluding unrelated names and whole-project counts', () => {
  const report = query({feature:'注文',person:'Ada',importance:'高',to:'2026-12-01',period:'day'});
  assert.deepEqual(report.contributions.map(c => [c.period,c.name,c.role,c.ids]),[['2026-12-01','Ada','実装',['b']]]);
  assert.deepEqual(report.events[0].evidence_refs,['#1']);
  assert.equal(report.graphs,null);
  assert.equal(report.periods[0].waiting,null);
  assert.doesNotMatch(JSON.stringify(report),/Beth/);
  assert.equal(events[1].people.length,3);
});

test('Static charts keep exact counts, evidence and observed gaps without interpreting data as markup', () => {
  const attack = '</summary><script>1</script>';
  const html = view({...work,events:[{...events[0],feature:attack,evidence_refs:[attack]}]},{format:'html'});
  assert.doesNotMatch(html,/<script>/);
  assert.match(html,/&lt;script&gt;/);
  assert.match(html,/missing/);
  assert.match(html,/a{64}/);
  assert.match(html,/<svg/);
});
