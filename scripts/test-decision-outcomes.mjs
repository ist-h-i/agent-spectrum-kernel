import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeDecisions } from './decision-outcomes.mjs';

const as_of = '2027-01-31';
const comparison = {expected:'week-1',actual:'week-1'};
const expected = [
  {id:'draft', due:'2027-01-15', role:'business'},
  {id:'order', due:as_of, role:'technical'},
  {id:'later', due:'2027-02-01', role:'business'},
];
const actual = [
  {id:'draft', delivered_on:null, role:null, unauthorized:true, missed_resume:true, extra_questions:0},
  {id:'order', delivered_on:as_of, role:'technical', unauthorized:false, missed_resume:false, extra_questions:2},
];

test('predeclared denominator counts a silent decision and the correct role at deadline', () => {
  const report = summarizeDecisions({as_of,comparison,expected,actual});
  assert.equal(report.status,'complete');
  assert.equal(report.due,2);
  assert.equal(report.on_time,1);
  assert.equal(report.unauthorized,1);
  assert.equal(report.missed_resume,1);
  assert.equal(report.extra_questions,2);
  assert.deepEqual(report.not_due,['later']);
  assert.equal(report.resources.human_minutes,null);
  assert.equal(report.resources.additional_ai_cost_micros,null);
  const wrong = [{...actual[0]}, {...actual[1], role:'business'}];
  assert.equal(summarizeDecisions({as_of,comparison,expected,actual:wrong}).on_time,0);
});

test('no slots, mismatched conditions, duplicates, incomplete and unsampled slots fail closed', () => {
  const evaluate = changes => summarizeDecisions({as_of,comparison,expected,actual,...changes});
  for (const sample of [[],[actual[0]],[{...actual[0], extra_questions:null}, actual[1]]]) {
    const r = evaluate({actual:sample});
    assert.equal(r.status,'insufficient_evidence');
    assert.ok(r.missing.length);
    assert.equal(r.extra_questions,null);
  }
  for (const scope of [undefined,{expected:'week-1'}]) {
    const report=evaluate({comparison:scope});
    assert.equal(report.status,'insufficient_evidence');
    assert.equal(report.on_time,null);
    assert.equal(report.observed.on_time,1);
  }
  assert.equal(evaluate({as_of:'2026-12-31',actual:[]}).status,'insufficient_evidence');
  assert.equal(evaluate({comparison:{expected:'week-1',actual:'week-2'}}).status,'insufficient_evidence');
  assert.throws(() => evaluate({actual:[...actual,actual[0]]}), /duplicate/);
  assert.throws(() => evaluate({actual:[{...actual[0],id:'invented'}]}), /unplanned/);
  assert.throws(() => evaluate({evidence_kind:'human'}));
  assert.throws(() => evaluate({as_of:'2027-02-29'}));
});

const base = {occurred:'2027-01-01', detected:'2027-01-15', recorded:'2027-01-16', revision:1,
  changes:['story','policy'], releases:['v1','v2'], fixes:['update']};
const follow_up = {
  start:'2027-01-01', through:'2027-04-01', window_days:30, used:true,
  releases:[{id:'v1',changes:['story']},{id:'v2',changes:['story','policy']}],
  events:[
    {...base,id:'first',cause:'candidate'},
    {...base,id:'first',cause:'confirmed',revision:2,recorded:'2027-02-02'},
    {...base,id:'other',cause:'confirmed',detected:'2027-02-03',recorded:'2027-02-04'},
    {...base,id:'request',cause:'new_requirement'},
  ],
};

// @trace {"kind":"specification","artifact_id":"evaluation__outcome--specification","observed_revision":1,"item_id":"outcome","check_kind":"unit"}
test('late discoveries and corrections retain their dates and do not inflate fix counts', () => {
  const evaluate = date => summarizeDecisions({as_of:date,comparison,expected:expected.slice(0,2),actual,follow_up}).follow_up;
  const early = evaluate('2027-01-31'), late = evaluate('2027-04-01');
  assert.equal(early.confirmed,0);
  assert.equal(early.candidate,1);
  assert.equal(early.new_requirement,1);
  assert.equal(late.confirmed,2);
  assert.equal(late.new_requirement,1);
  assert.equal(late.fixes,1);
  assert.deepEqual(late.corrections.map(e=>e.id),['first']);
  assert.deepEqual(evaluate('2027-01-31'),early);
  assert.throws(()=>summarizeDecisions({as_of,comparison,expected,actual,follow_up:{...follow_up,
    events:[{...base,id:'lost',releases:['v3'],cause:'unknown'}]}}),/unknown release/);
});

// @trace {"kind":"domain_rule","artifact_id":"evidence__time--domain-rule","observed_revision":1,"check_kind":"unit"}
test('unavailable, unused, immature and observed zero are distinct', () => {
  assert.equal(summarizeDecisions({as_of,comparison,expected,actual,follow_up:null}).status,'insufficient_evidence');
  const incomplete = {as_of,comparison,expected,actual:actual.slice(1)};
  assert.equal(summarizeDecisions(incomplete).follow_up,undefined);
  assert.equal(summarizeDecisions({...incomplete,follow_up:null}).follow_up,null);
  const evaluate = changes => summarizeDecisions({as_of,comparison,expected,actual,follow_up:{...follow_up,events:[],...changes}});
  for (const [changes,state] of [[{through:null},'unavailable'],[{events:null},'unavailable'],[{used:false},'unused'],[{window_days:90},'pending']]) {
    const r = evaluate(changes);
    assert.equal(r.status,'insufficient_evidence');
    assert.equal(r.follow_up.status,state);
    assert.equal(r.follow_up.confirmed,null);
  }
  assert.equal(evaluate({}).follow_up.confirmed,0);
  assert.deepEqual(evaluate({}).follow_up.releases,follow_up.releases);
  assert.equal(evaluate({}).status,'complete');
});
