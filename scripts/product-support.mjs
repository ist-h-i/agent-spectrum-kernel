#!/usr/bin/env node
// Hypothetical support options only. No automatic assignment or causal inference.
import assert from 'node:assert/strict';
import { day, uniqueRows } from './decision-outcomes.mjs';
import { category, label, planningInput } from './product-history.mjs';
import { supportHtml } from './product-support-view.mjs';

const amount = n => Number.isFinite(n) && n >= 0;
const effects = ['duty_gap','review_delay','none_observed','unknown'];
const sameBasis = (a,b) => a.valid && b.valid && a.period_days === b.period_days && a.scope === b.scope
  && ['phase','usage','impact'].every(k=>a[k] !== 'unknown' && a[k] === b[k]);

function assessReviews(records,series,plans,asOf) {
  return records.filter(r=>day(r.from)<=asOf).map(r=>{
    assert.ok(r.from < day(r.to),'review period must advance');
    assert.ok(r.selection_ref,'a review requires a selection reference');
    const selected = {from:r.from,to:r.to,selection_ref:label(r.selection_ref),
      action:category(r.action,['staff','loan','customer','specialist','scope']),
      expected:category(r.expected,['reduce_wait','reduce_backlog','free_capacity'])};
    if (r.to > asOf || r.decision == null) return {...selected,recorded_decision:null};
    const history = demand(series,plans.get(r.to),r.to);
    const before=history.get(r.from), after=history.get(r.to);
    const comparable = before?.waiting != null && after?.waiting != null && sameBasis(before,after);
    const recorded_decision=category(r.decision,['continue','adjust','withdraw','hold']);
    return {...selected,comparable,recorded_decision,review_ref:label(r.review_ref),
      waiting:[before?.waiting ?? null,after?.waiting ?? null],ready:[before?.ready ?? null,after?.ready ?? null],
      effect:category(r.effect ?? 'unknown',effects)};
  }).sort((a,b)=>a.to.localeCompare(b.to));
}

function demand(series,plan,asOf) {
  const observations = uniqueRows((plan?.history ?? []).filter(row=>day(row.as_of)<=asOf),row=>row.as_of);
  // Waiting and completeness depend on unresolved topics carried from earlier observations.
  const history = new Map(), corrected = new Set();
  for (const source of series) {
    const row = observations.get(source.as_of);
    if (source.recorded_on > asOf) corrected.add(source.scope);
    const knownThen = !corrected.has(source.scope);
    const valid = Boolean(row && source.status === 'observed' && knownThen && source.scope === row.scope
      && row.source_revision === source.source_revision && row.unit === 'person_days'
      && Number.isSafeInteger(row.period_days) && row.period_days > 0 && amount(row.ready));
    history.set(source.as_of,{valid,as_of:source.as_of,scope:source.scope ?? null,period_days:valid ? row.period_days : null,
      phase:source.operation?.phase ?? 'unknown',impact:source.operation?.impact ?? 'unknown',usage:source.operation?.usage ?? 'unknown',
      ready:valid ? row.ready : null,waiting:knownThen ? source.waiting : null});
  }
  return history;
}

function evaluate(product,forecasts,records,asOf) {
  const plans = uniqueRows(forecasts.filter(p=>day(p.as_of)<=asOf),p=>p.as_of);
  const plan = plans.get(asOf);
  const current=product.series.at(-1), gaps=[], actions=[];
  const specialty = category(plan?.specialty ?? 'unknown',['workflow','billing','data','platform','unknown']);
  const alternate = category(plan?.alternate ?? null,['technical','operations','business',null]);
  const history = demand(product.series,plan,asOf);
  const reviews = assessReviews(records,product.series,plans,asOf);
  uniqueRows(reviews,r=>r.action+'/'+r.to);
  const complete = uniqueRows(reviews.filter(r=>r.recorded_decision),r=>r.review_ref);
  const latestReviews = new Map([...complete.values()].map(r=>[r.action,r.recorded_decision]));
  const paused = [...latestReviews.keys()].filter(a=>['withdraw','hold'].includes(latestReviews.get(a)));
  const latest = history.get(current.as_of);
  const cap = plan?.capacity;
  const reservations = ['shared','duty','training','minimum'].map(key=>cap?.[key]);
  let available = null;
  if (!latest.valid || current.as_of !== asOf) gaps.push('period');
  if (specialty === 'unknown') gaps.push('specialty');
  if (cap?.unit === 'person_days' && cap.period_days === latest.period_days &&
      amount(cap.days) && reservations.every(amount) && ['gross','net'].includes(cap.basis)) {
    const days = cap.basis === 'net' ? cap.days : cap.days - reservations.reduce((a,b)=>a+b);
    if (days >= 0 && latest.valid && current.as_of === asOf) available = days;
  }
  if (available === null) gaps.push('capacity');
  const shortfall = available === null ? null : Math.max(0,latest.ready-available);
  const fresh = current.as_of === asOf && current.status === 'observed';
  if (!fresh) gaps.push('observation');
  const waiting = fresh ? current.topics.filter(t=>t.state==='waiting') : [];
  for (const reason of ['customer','specialist']) {
    if (plan && !paused.includes(reason) && waiting.some(t=>t.reason_code === reason)) actions.push(reason);
  }
  const context = current.operation;
  if (!context || context.usage === 'unknown') gaps.push('usage');
  if (!context || context.phase === 'unknown' || context.impact === 'unknown' || context.remaining_days == null) gaps.push('context');
  const recent = [...history.values()].slice(-3);
  const increasing = recent.length === 3 && recent.every((p,i)=>sameBasis(p,latest) && (i===0 || p.ready > recent[i-1].ready));
  if (shortfall > 0 && !gaps.length) {
    const limited = context.phase !== 'live' || context.remaining_days < latest.period_days || context.usage !== 'observed';
    if (limited && !paused.includes('scope')) actions.push('scope');
    else if (!limited && increasing && !paused.includes('staff')) actions.push('staff');
    else if (!limited && !increasing) gaps.push('trend');
  }
  let loan = null;
  if (available !== null && available > latest.ready && !paused.includes('loan')
    && current.waiting === 0 && current.blocked_work === 0
    && current.topics.every(t=>['decided','withdrawn'].includes(t.stage) && !t.review_due)) {
    if (!alternate || !plan.backup_ref) gaps.push('alternate');
    const lastDay = Date.parse(asOf) + Math.min(latest.period_days,context.remaining_days ?? 0) * 86400000;
    if (!plan.return_by || day(plan.return_by) <= asOf || Date.parse(plan.return_by) > lastDay
      || !['duty_gap','demand_increase'].includes(plan.recall) || !effects.includes(plan.impact)
      || plan.impact === 'unknown') gaps.push('recall');
    if (!gaps.length) {
      loan = {return_by:plan.return_by,recall:plan.recall,impact:plan.impact,backup_ref:label(plan.backup_ref)};
      actions.push('loan');
    }
  }
  if (!actions.length) actions.push('hold');
  const capacity = available===null ? null : {basis:cap.basis,days:cap.days,shared:cap.shared,duty:cap.duty,
    training:cap.training,minimum:cap.minimum,deductions:cap.basis==='gross'?reservations.reduce((a,b)=>a+b):0};
  return {product_id:product.product_id,series:product.series,specialty,alternate,ready:fresh ? latest.ready : null,
    period_days:latest.period_days,fresh,demand:[...history.values()],capacity,available,shortfall,gaps,actions,loan,
    reviews,paused};
}

export function productSupport(history,input) {
  assert.equal(history.contract,'ask.product-history@1.0.0');
  assert.equal(input.contract,'ask.product-plans@1.0.0');
  assert.ok(history.evidence_kind === 'synthetic' && input.evidence_kind === 'synthetic','synthetic only');
  // Replacing a forecast must not clear a prior withdrawal or hold.
  const plans = Map.groupBy(input.plans,p=>p.product_id);
  const reviews = Map.groupBy(input.reviews,r=>r.product_id);
  return {contract:'ask.product-support@1.0.0',as_of:history.as_of,evidence_kind:'synthetic',
    rollout_authorized:false,products:history.products.map(p=>
      evaluate(p,plans.get(p.product_id) ?? [],reviews.get(p.product_id) ?? [],history.as_of))};
}

if (import.meta.main) {
  const {history,plans,write,html}=planningInput(true);
  const report=productSupport(history,plans);
  write(html ? supportHtml(report) : report);
}
