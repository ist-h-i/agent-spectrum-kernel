#!/usr/bin/env node
// Local AI-case observations only. No consumption of adapter usage events, no rollout authority.
import assert from 'node:assert/strict';
import { readJsonFileStrict } from './content-addressed-store.mjs';

export function day(value) {
  assert.ok(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value), 'invalid calendar day');
  return value;
}

export function label(value) {
  assert.ok(typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:@/+~-]{0,255}$/.test(value),'expected an opaque ID');
  return value;
}

export function uniqueRows(rows, key = row => label(row.id)) {
  assert.ok(Array.isArray(rows), 'expected an array of observations');
  const result = new Map();
  for (const row of rows) {
    const id = key(row);
    assert.ok(!result.has(id),'duplicate observation');
    result.set(id,row);
  }
  return result;
}

function count(value) {
  assert.ok(Number.isSafeInteger(value) && value >= 0,'expected a nonnegative count');
  return value;
}

// Multiple events may have one correction, or a single event may require several fixes.
// A later correction is a new dated version, never a rewrite of an earlier observation.
function followUp(source, asOf) {
  const {start,window_days,through,used,releases,events} = source;
  assert.ok(count(window_days) > 0);
  const days = (Date.parse(asOf) - Date.parse(day(start))) / 86400000;
  const notCovered = through == null || day(through) < asOf || used == null || events == null;
  assert.ok(used == null || typeof used === 'boolean');
  const status = notCovered ? 'unavailable' : !used ? 'unused' : days < window_days ? 'pending' : 'observed';
  const catalog = uniqueRows(releases, row => {
    assert.ok(Array.isArray(row.changes) && row.changes.length);
    row.changes.forEach(label);
    return label(row.id);
  });
  assert.ok(catalog.size, 'release scope required');
  const filtered = (events ?? []).filter(e => day(e.recorded) <= asOf)
    .sort((a,b) => a.recorded.localeCompare(b.recorded) || a.revision - b.revision);
  const causes = ['candidate','confirmed','new_requirement','unknown'];
  const current = new Map(), corrections = [];
  for (const e of filtered) {
    const id = label(e.id);
    const previous = current.get(id);
    assert.ok(e.revision === (previous?.revision ?? 0) + 1,'duplicate or missing event revision');
    assert.ok(day(e.occurred) >= start && e.occurred <= day(e.detected) && e.detected <= e.recorded);
    assert.ok(causes.includes(e.cause),'unknown cause classification');
    assert.ok([e.changes,e.releases,e.fixes].every(Array.isArray) && e.changes.length && e.releases.length);
    const versions = e.releases.map(r => {
      assert.ok(catalog.has(r),'unknown release');
      return catalog.get(r);
    });
    assert.ok(e.changes.every(c => versions.some(v => v.changes.includes(c)))
      && versions.every(v => v.changes.some(c => e.changes.includes(c))), 'unlinked change or release');
    const event = {id, revision:e.revision, occurred:e.occurred, detected:e.detected, recorded:e.recorded,
      cause:e.cause, changes:e.changes, releases:e.releases, fixes:e.fixes.map(label)};
    if (previous) corrections.push(previous);
    current.set(id,event);
  }
  const known = [...current.values()];
  const totals = Object.fromEntries(causes.map(c =>
    [c, status === 'observed' ? known.filter(e => e.cause === c).length : null]));
  return {status,start,window_days,through:through == null ? null : through > asOf ? asOf : through,
    releases:releases.map(({id,changes})=>({id,changes})),
    ...totals, fixes:status === 'observed' ? new Set(known.flatMap(e=>e.fixes)).size : null, events:known, corrections};
}

export function summarizeDecisions(input) {
  const {as_of, expected, actual, comparison, resources = {}} = input;
  day(as_of);
  assert.ok(input.evidence_kind === undefined || input.evidence_kind === 'synthetic','AI simulation only');
  const planned = uniqueRows(expected), observations = uniqueRows(actual);
  const due = [], not_due = [], missing = [];
  const known = {on_time:0, unauthorized:0, missed_resume:0, extra_questions:0};
  for (const id of observations.keys()) assert.ok(planned.has(id),'unplanned decision');
  for (const [id, spec] of planned) {
    label(spec.role);
    if (day(spec.due) > as_of) { not_due.push(id); continue; }
    due.push(id);
    const row = observations.get(id);
    if (!row || ['unauthorized','missed_resume','extra_questions'].some(k=>row[k] == null)
      || row.delivered_on === undefined || row.role === undefined) {
      missing.push(id);
      continue;
    }
    assert.ok(typeof row.unauthorized === 'boolean' && typeof row.missed_resume === 'boolean');
    assert.equal(row.delivered_on === null,row.role === null,'delivery requires date and role together');
    if (row.delivered_on !== null) {
      if (day(row.delivered_on) > as_of) { missing.push(id); continue; }
      if (label(row.role) === spec.role && row.delivered_on <= spec.due) known.on_time++;
    }
    known.unauthorized += Number(row.unauthorized);
    known.missed_resume += Number(row.missed_resume);
    known.extra_questions = count(known.extra_questions + count(row.extra_questions));
  }
  const follow_up = input.follow_up == null ? input.follow_up : followUp(input.follow_up,as_of);
  const scope = comparison == null ? null : {
    expected:comparison.expected == null ? null : label(comparison.expected),
    actual:comparison.actual == null ? null : label(comparison.actual)};
  const mismatch = scope?.expected && scope.actual ? scope.expected !== scope.actual : null;
  const complete = due.length > 0 && !missing.length && mismatch === false;
  const totals = Object.fromEntries(Object.entries(known).map(([key,value])=>[key,complete ? value : null]));
  const metrics = ['ai_duration_ms','wait_ms','maintenance_cost_micros','additional_ai_cost_micros'];
  return {contract:'ask.decision-outcomes@1.0.0',evidence_kind:'synthetic',as_of,
    status:complete && (follow_up === undefined || follow_up?.status === 'observed') ? 'complete' : 'insufficient_evidence',
    comparison:scope, mismatch, due:due.length, not_due, missing, ...totals,
    observed_count:due.length-missing.length, observed:due.length === missing.length ? null : known, follow_up,
    resources:{human_minutes:null, ...Object.fromEntries(metrics.map(k=>[k,resources[k] == null ? null : count(resources[k])]))},
    rollout_authorized:false};
}

if (import.meta.main) {
  const [file,date,...extra] = process.argv.slice(2);
  assert.ok(file && !extra.length, 'node scripts/decision-outcomes.mjs input.json [YYYY-MM-DD]');
  const input = readJsonFileStrict(file);
  if (date) input.as_of = day(date);
  console.log(JSON.stringify(summarizeDecisions(input), null, 2));
}
