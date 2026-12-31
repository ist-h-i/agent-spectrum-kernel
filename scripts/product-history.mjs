#!/usr/bin/env node
// Synthetic planning exercises. Only project-scoped IDs, role categories and counts cross this boundary.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { readJsonFileStrict } from './content-addressed-store.mjs';
import { day, label as identifier, uniqueRows } from './decision-outcomes.mjs';

export function label(value) {
  identifier(value);
  // A topic or evidence ID may carry a numeric revision, never an email address.
  assert.ok(/^[\w.:~-]+(?:@[0-9]+)?$/.test(value),'expected an opaque reference');
  return value;
}

export function category(key, choices) {
  assert.ok(choices.includes(key), 'unsupported category');
  return key;
}
const positive = value => {
  assert.ok(Number.isSafeInteger(value) && value > 0, 'invalid revision');
  return value;
};
const ids = rows => [...uniqueRows(rows,label).keys()];
const days = (from,until) => (Date.parse(until)-Date.parse(from))/86400000;

function operation(source) {
  const remaining_days = source.remaining_days ?? null;
  assert.ok(remaining_days === null || (Number.isSafeInteger(remaining_days) && remaining_days >= 0),'invalid remaining days');
  const usage_ref = source.usage_ref ? label(source.usage_ref) : null;
  return {
    phase:category(source.phase ?? 'unknown',['pilot','live','retiring','unknown']),
    usage:usage_ref ? category(source.usage,['observed','none_observed','unknown']) : 'unknown',
    impact:category(source.impact ?? 'unknown',['customers','operations','both','unknown']),
    remaining_days,usage_ref
  };
}

function coverage(snapshot, prior, lastStale) {
  if (snapshot.activities == null || snapshot.model == null) return null;
  const activities = ids(snapshot.activities);
  const links = uniqueRows(snapshot.model);
  const previous = new Set(prior?.activities);
  const stale = [], broken = [], unknown = [], unregistered = [], excluded = [], current = new Map();
  for (const id of activities) {
    const link = links.get(id);
    if (!link) unregistered.push(id);
    else if ((link.lifetime ?? 'active') !== 'active' || ['proposed','retired','training'].includes(link.status)) excluded.push(id);
    else if (link.status === 'broken') broken.push(id);
    else if (!['active','accepted'].includes(link.status ?? 'active')) unknown.push(id);
    else if (link.evidence_ref == null || link.check_ref == null || link.observed_revision == null) unknown.push(id);
    else if (positive(link.observed_revision) !== snapshot.source_revision) {
      const old = lastStale?.find(item=>item.id === id && item.observed_revision === link.observed_revision);
      stale.push({id, observed_revision:link.observed_revision, since:old?.since ?? snapshot.as_of});
    } else {
      current.set(id,{id,evidence_ref:label(link.evidence_ref),check_ref:label(link.check_ref)});
    }
  }
  const subset = part => ({current:part.filter(id=>current.has(id)).length,total:part.length});
  return {...subset(activities),links:[...current.values()],stale,broken,unknown,unregistered,excluded,
    new_stale:stale.filter(item=>item.since === snapshot.as_of).map(item=>item.id),
    retained:prior?.coverage ? subset(activities.filter(id=>previous.has(id))) : null,
    added:prior?.coverage ? subset(activities.filter(id=>!previous.has(id))) : null};
}

// The start date describes readiness to ask, not topic creation. Intervals are [from,until).
function wait(topic,date) {
  if (topic.state !== 'waiting' || topic.ready_on == null) return null;
  let start = day(topic.ready_on);
  assert.ok(start <= date,'future waiting start');
  let duration = days(start,date);
  for (const hold of topic.holds ?? []) {
    assert.ok(start <= day(hold.from) && hold.from < day(hold.until),'invalid or overlapping hold');
    if (hold.from < date) duration -= days(hold.from,hold.until < date ? hold.until : date);
    start = hold.until;
  }
  return duration;
}

// As in decision-proposal, a progress edit does not replace a selection.
function selectionRevision(t) {
  let selected = t.revision;
  if (t.state === 'decided') for (const e of (t.history ?? []).toReversed()) {
    if (e.state !== 'decided') break;
    assert.equal(e.revision,selected-1,'decision history gap');
    selected = e.revision;
  }
  return selected;
}

// Keep comparison evidence through gaps, without filling a missing measurement.
function remember(previous,row,topic,decision) {
  const old = previous.get(row.topic_id);
  const source = old?.revision === row.revision && topic.blocks == null
    ? {...topic,blocks:old.source.blocks} : topic;
  let selection = topic.state === 'decided' ? old?.selection : null;
  if (topic.state === 'decided' && decision?.decision === 'decided') {
    const {revision,scope,evidence_ref,disposition,effective_from,effective_until} = decision;
    const terms = {revision,scope,evidence_ref,disposition,effective_from,effective_until};
    if (selection?.revision === revision) assert.deepEqual(terms,selection,'selection revision conflict');
    selection = terms;
  }
  previous.set(row.topic_id,{...row,source,selection});
}

function projectedTopics(snapshot,previous) {
  if (snapshot.topics == null) return {topics:null,waiting:null,blocked_work:null,changes:null};
  const topics = uniqueRows(snapshot.topics,t=>label(t.topic_id));
  const decisions = uniqueRows(snapshot.decisions ?? [],d=>label(d.topic_id));
  for (const [id,d] of decisions) {
    assert.ok(topics.has(id),'missing topic');
    assert.equal(selectionRevision(topics.get(id)),positive(d.revision),'decision revision mismatch');
  }
  const changes = {opened:[],continued:[],resolved:[],reopened:[]};
  const rows = [], work = new Set();
  for (const [topic_id,t] of topics) {
    const old = previous.get(topic_id), d = decisions.get(topic_id);
    const revision = positive(t.revision);
    assert.ok(!old || old.revision <= revision,'topic revision rollback');
    if (old?.revision === revision) {
      // Compare the recorded state, before applying today's hold interval.
      const prior = old.source;
      assert.deepEqual({...t,blocks:null},{...prior,blocks:null},'topic revision conflict');
      if (t.blocks != null && prior.blocks != null) assert.deepEqual(t.blocks,prior.blocks,'topic revision conflict');
    }
    if (t.at != null) assert.ok(day(t.at) <= snapshot.as_of,'future topic');
    const waiting_days = wait(t,snapshot.as_of);
    const held = t.state === 'waiting' && t.holds?.some(h=>h.from <= snapshot.as_of && snapshot.as_of < h.until);
    const state = held ? 'deferred' : category(t.state,['new','deferred','investigating','waiting','decided','withdrawn','reopened']);
    const matched = d?.decision === 'decided' && d.evidence_ref && state === 'decided' &&
      (d.effective_from == null || day(d.effective_from) <= snapshot.as_of) &&
      (d.effective_until == null || snapshot.as_of < day(d.effective_until)) &&
      (t.scope == null || t.scope === d.scope) &&
      (t.evidence_refs === undefined || (Array.isArray(t.evidence_refs) && t.evidence_refs.includes(d.evidence_ref)));
    let stage = state;
    if (d?.implementation === 'implemented' && !matched) {
      stage = 'approval_unknown';
    } else if (state === 'decided' && !matched) stage = 'unconfirmed';
    else if (state === 'decided' && !['reflected','not_required'].includes(d.reflection)) stage = 'pending_reflection';
    const open = !['decided','withdrawn'].includes(state) || ['approval_unknown','unconfirmed'].includes(stage);
    const disposition = state === 'decided' && !open ?
      category(d.disposition ?? null,['adopted','declined','risk_accepted',null]) : null;
    const review_on = t.review_on ? day(t.review_on) : null;
    const blocks = t.blocks == null ? null : ids(t.blocks);
    for (const job of blocks ?? []) work.add(job);
    if (open) {
      const reopened = (old && !old.open) || (state === 'reopened' && old?.state !== 'reopened');
      changes[reopened ? 'reopened' : old ? 'continued' : 'opened'].push(topic_id);
    } else if (old?.open) changes.resolved.push(topic_id);
    rows.push({topic_id,revision,state,stage,disposition,open,blocks,waiting_days,
      since:old?.stage === stage ? old.since : snapshot.as_of,
      reason_code:category(t.reason_code ?? 'unknown',['customer','specialist','internal','unknown']),
      review_on,review_due:review_on !== null && review_on <= snapshot.as_of,
      decision_revision:matched ? d.revision : null,evidence_ref:matched ? label(d.evidence_ref) : null,
      implementation:category(d?.implementation ?? 'unknown',['implemented','not_implemented','linked','unknown']),
      verification:category(d?.verification ?? 'unknown',['passed','failed','unknown','stale','skipped','not_run','unverified','missing'])});
  }
  changes.unobserved = [...previous.keys()].filter(id=>{
    const last=previous.get(id);
    return !topics.has(id) && (last.blocks?.length!==0 || !['decided','withdrawn'].includes(last.stage)
      || last.disposition==='risk_accepted' || last.review_on !== null || last.selection?.effective_until != null);
  });
  for (const row of rows) remember(previous,row,topics.get(row.topic_id),decisions.get(row.topic_id));
  const incomplete = changes.unobserved.length > 0;
  return {topics:rows,waiting:incomplete ? null : rows.filter(t=>t.state === 'waiting').length,
    blocked_work:incomplete || rows.some(t=>t.blocks===null) ? null : work.size,changes};
}

function seriesFor(product,periods,asOf) {
  const joined = day(product.joined);
  const byDate = new Map();
  for (const entry of product.snapshots) {
    if (day(entry.recorded_on) > asOf) continue;
    const date = day(entry.as_of);
    assert.ok(periods.includes(date) && date >= joined && date <= entry.recorded_on,'snapshot period mismatch');
    if (!byDate.has(date)) byDate.set(date,[]);
    byDate.get(date).push(entry);
  }
  // Missing snapshots or absent IDs do not settle the last known open item.
  const series = [], known = new Map(), lastStale = new Map();
  for (const date of periods) {
    const versions = byDate.get(date) ?? [];
    if (!versions.length) {
      series.push({as_of:date,status:date < joined ? 'before_joining' : 'missing',waiting:null,blocked_work:null,coverage:null});
      continue;
    }
    versions.sort((a,b)=>a.revision-b.revision);
    versions.forEach((v,i)=>assert.ok(v.revision === i+1 && (!i || versions[i-1].recorded_on < v.recorded_on),
      'duplicate, missing or unordered snapshot revision'));
    const snapshot = versions.at(-1), scope = label(snapshot.scope);
    const source_revision = positive(snapshot.source_revision);
    const prior = series.at(-1)?.scope === scope ? series.at(-1) : null;
    const change = snapshot.change;
    const model = coverage(snapshot,prior,lastStale.get(scope));
    if (model) lastStale.set(scope,model.stale);
    if (!known.has(scope)) known.set(scope,new Map());
    const issues = projectedTopics(snapshot,known.get(scope));
    series.push({as_of:date, recorded_on:snapshot.recorded_on, revision:snapshot.revision, scope, source_revision,
      status:!model || issues.blocked_work === null ? 'partial' : 'observed',
      operation:operation(snapshot.operation ?? {}),activities:snapshot.activities == null ? null : ids(snapshot.activities),coverage:model,...issues,
      change:change ? {ref:label(change.ref),role:category(change.role,['business','technical','operations']),
        kind:category(change.kind ?? 'unknown',['scope','decision','implementation','verification','unknown']),
        handoff:category(change.handoff,['found','missed','unknown'])} : null});
  }
  return series;
}

export function productHistory(input,{as_of,allow}) {
  assert.equal(input.contract,'ask.product-snapshots@1.0.0');
  assert.equal(input.evidence_kind,'synthetic','synthetic planning data only');
  day(as_of);
  const allowed = new Set(ids(allow));
  assert.ok(allowed.size,'explicit product scope required');
  const periods = ids(input.periods).map(day).filter(date=>date <= as_of).sort();
  assert.ok(periods.length,'no eligible periods');
  // Scope is supplied separately by the caller. Ignore any scope claims in the data.
  const visible = uniqueRows(input.products.filter(p=>allowed.has(p.product_id)),p=>label(p.product_id));
  const products = [...visible].map(([product_id,p])=>({product_id,series:seriesFor(p,periods,as_of)}));
  return {contract:'ask.product-history@1.0.0',evidence_kind:'synthetic',rollout_authorized:false,as_of,periods,products};
}

export function planningInput(support = false) {
  const {positionals,values} = parseArgs({allowPositionals:true,options:{
    'as-of':{type:'string'}, allow:{type:'string'}, out:{type:'string'}, ...(support ? {html:{type:'boolean'}} : {})}});
  assert.ok(positionals.length === (support ? 2 : 1) && values.allow && values['as-of'],
    'snapshots.json [plans.json] --allow product,product --as-of YYYY-MM-DD [--out new-file]');
  const history = productHistory(readJsonFileStrict(positionals[0]),{allow:values.allow.split(','),as_of:values['as-of']});
  return {history,plans:support ? readJsonFileStrict(positionals[1]) : null,write(data){
    const content = (values.html ? data : JSON.stringify(data,null,2)) + '\n';
    if (values.out) writeFileSync(values.out,content,{flag:'wx',mode:0o600});
    else process.stdout.write(content);
  },html:values.html};
}

if (import.meta.main) {
  const {history,write} = planningInput();
  write(history);
}
