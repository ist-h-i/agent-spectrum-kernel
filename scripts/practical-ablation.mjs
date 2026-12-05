// Read-only view of an approved practical run. Only the host sees the journal,
// observer annotations and private mapping. No new executor, judge or gate.
import assert from 'node:assert/strict';
import { canonicalDigest } from './content-addressed-store.mjs';
import { instructionBytesDigest } from './instruction-environment.mjs';
import { readRunJournal } from './instruction-run-journal.mjs';
import { ablationTracePath, practicalEvaluationRows, validatePracticalAblation } from './practical-evaluation-runner.mjs';

function index(rows, key, allowed) {
  assert.ok(Array.isArray(rows), 'expected a list of ablation observations');
  const map = new Map();
  for (const row of rows) {
    assert.ok(allowed.has(row[key]) && !map.has(row[key]), 'unknown or duplicate ablation observation');
    map.set(row[key], row);
  }
  return map;
}

function boundArtifact(artifacts, path, digest) {
  if (typeof path !== 'string' || !path || typeof digest !== 'string'
    || !/^sha256:[a-f0-9]{64}$/u.test(digest) || digest === instructionBytesDigest(Buffer.alloc(0))) return false;
  const matches = artifacts.filter(ref => ref.path === path);
  return matches.length === 1 && matches[0].digest === digest;
}

function observedAttempt(a, item, spec) {
  const output = a.original_result.output ?? {};
  const artifacts = output.task?.provider_observation?.artifacts ?? [];
  if (item) assert.equal(item.result_digest, a.result_digest, 'ablation result drift');
  let access = 'unknown', leakage = 'unknown';
  if (item?.trace) {
    const trace = item.trace;
    assert.ok(boundArtifact(artifacts, trace.artifact?.path, trace.artifact?.digest), 'unbound task trace');
    assert.ok(['loaded', 'used', 'not_loaded', 'unknown'].includes(trace.access));
    assert.ok(['observed', 'none_observed', 'unknown'].includes(trace.leakage));
    // Only the planned execution log counts. Reject renamed copies of
    // another artifact even if a custom provider did not identify its answer.
    const planned = ablationTracePath(spec);
    const alias = artifacts.some(ref => ref.path !== planned && ref.digest === trace.artifact.digest);
    if (trace.artifact.path === planned && !alias) ({ access, leakage } = trace);
  }
  if (item?.text !== undefined) {
    assert.ok(spec.judge && typeof item.text === 'string' && item.text.trim(), 'unexpected or empty answer');
    const digest = instructionBytesDigest(Buffer.from(item.text));
    assert.ok(boundArtifact(artifacts, spec.judge.artifact, digest), 'unbound judge answer');
  }
  const expectAbsent = spec.change === 'remove' && a.row.condition === 'candidate';
  const integrity = output.context_integrity ?? 'unverified';
  const violation = leakage === 'observed' || integrity === 'changed'
    || (access !== 'unknown' && (access === 'not_loaded') !== expectAbsent);
  const adherence = violation ? 'violated'
    : access === 'unknown' || leakage === 'unknown' || integrity !== 'preserved' ? 'unknown' : 'consistent';
  return { attempt_id: a.id, result_digest: a.result_digest, block_id: a.row.block_id, condition: a.row.condition,
    status: a.original_result.status, closed: output.ready_for_next_root === true, selected: a.included_in_comparison,
    reported_outcome: a.observation.outcome, integrity, access, leakage, adherence };
}

function blindPair(plan, rows, texts) {
  const { criterion } = plan.ablation.judge;
  // Refuse obvious disclosures. The host still reviews implicit clues and
  // sensitive content before forwarding either isolated packet.
  const labels = plan.conditions.flatMap(c => [c.id, c.context.model]).filter(Boolean);
  for (const text of [...texts, criterion]) {
    assert.ok(!labels.some(label => text.toLowerCase().includes(label.toLowerCase())), 'answer or criterion reveals a condition or model');
  }
  const seed = canonicalDigest([plan, rows.map(a => [a.attempt_id, a.result_digest])]);
  const first = parseInt(seed.at(-1), 16) % 2;
  return [first, 1 - first].map(i => {
    const A = texts[i], B = texts[1 - i];
    const id = canonicalDigest([seed, i, A, B]);
    return { packet: { id, criterion, A, B }, order: [plan.conditions[i].id, plan.conditions[1 - i].id] };
  });
}

function preference(orders, votes) {
  const [a, b] = orders.map(({ packet, order }) => {
    const vote = votes.get(packet.id)?.choice;
    if (vote == null || vote === 'tie') return vote;
    return order[vote === 'A' ? 0 : 1];
  });
  if (!a || !b) return null;
  return a === b ? a : 'order_sensitive';
}

export function inspectAblation(root, record, judge) {
  const { state } = readRunJournal(root);
  // A grade revision can change which attempts count. Use the report in
  // the current human packet, never the superseded inner run for this path.
  if (state?.gate?.packet?.ablation_review) {
    const { kind, packet } = state.gate;
    assert.ok(['result', 'change'].includes(kind) && state.evaluation_decision?.disposition === 'approved',
      'need a pending ablation judgment');
    const plan = state.outputs.select.practical_plan;
    assert.equal(canonicalDigest(plan), packet.ablation_review.plan_digest, 'ablation plan drift');
    if (record === undefined && judge === undefined) return packet.ablation_review;
    return analyzeAblation(plan, packet.report, record, judge);
  }
  assert.ok(state?.status === 'completed' && state.report?.kind === 'practical_evaluation_run_report_v1',
    'need a completed practical Eval journal');
  assert.equal(state.evaluation_decision?.disposition, 'approved', 'ablation cases were not approved');
  return analyzeAblation(state.plan, state.report, record, judge);
}

// The supervised gate uses its approved plan and retained report, including
// any admitted grade revision. Never reopen a mutable external run by path.
export function analyzeAblation(plan, report, record = {}, judge) {
  assert.ok(plan.ablation, 'ablation must be declared before case approval');
  const assignments = practicalEvaluationRows(plan);
  validatePracticalAblation(plan);
  assert.ok(record && !Array.isArray(record) && typeof record === 'object'
    && Object.keys(record).every(k => ['items', 'votes'].includes(k)), 'invalid private ablation record');
  const items = index(record.items ?? [], 'attempt_id', new Set(report.all_attempts.map(a => a.id)));
  const attempts = report.all_attempts.map(a => observedAttempt(a, items.get(a.id), plan.ablation));
  const pairs = report.pragmatic.blocks.map(({ block_id, trials }) => {
    const rows = trials.map(t => attempts.find(a => a.selected && a.block_id === block_id && a.condition === t.condition));
    const matched = rows.every(a => a?.status === 'completed' && a.closed && a.adherence === 'consistent');
    const texts = rows.map(a => items.get(a?.attempt_id)?.text);
    const orders = matched && texts.every(Boolean) ? blindPair(plan, rows, texts) : [];
    return { block_id, matched, orders, selected: rows.map(a => a?.attempt_id ?? null),
      outcomes: rows.map(a => matched ? a.reported_outcome : 'unknown'),
      answer_bytes: texts.map(t => t ? Buffer.byteLength(t) : null) };
  });
  const ready = pairs.filter(p => p.orders.length);
  if (judge !== undefined) {
    assert.ok(['first', 'reverse'].includes(judge) && plan.ablation.judge, 'need a planned judge and first or reverse');
    assert.ok(ready.length, 'no matched pairs with bound answers');
    return ready.map(p => p.orders[judge === 'first' ? 0 : 1].packet);
  }
  const ids = new Set(ready.flatMap(p => p.orders.map(o => o.packet.id)));
  const votes = index(record.votes ?? [], 'id', ids);
  for (const v of votes.values()) assert.ok(['A', 'B', 'tie', null].includes(v.choice), 'invalid blind preference');
  const cases = plan.cases.map(c => {
    const blocks = new Set(assignments.filter(r => r.case_id === c.id).map(r => r.block_id));
    const rows = pairs.filter(p => blocks.has(p.block_id));
    const values = rows.flatMap(p => p.outcomes);
    const saturation = rows.length < 2 || values.includes('unknown') ? null
      : values.every(v => v === 'pass') ? 'ceiling' : values.every(v => v === 'fail') ? 'floor' : 'mixed';
    return { case_id: c.id, planned_pairs: rows.length, matched_pairs: rows.filter(p => p.matched).length, saturation };
  });
  // A vote correction can leave the aggregate preference unchanged. Bind
  // each reviewed observation and vote without retaining private answer text.
  const ordered = map => [...map.keys()].sort().map(id => map.get(id));
  const record_digest = canonicalDigest({ items: ordered(items), votes: ordered(votes) });
  return { evidence_kind: plan.evidence_kind, plan_digest: canonicalDigest(plan), record_digest, ablation: plan.ablation,
    unknown_context: report.pragmatic.blocks[0].contrasts[0].unknown_fields,
    assigned: assignments.length, attempts, cases, pairs: pairs.map(({ orders, ...pair }) => {
      const winner = preference(orders, votes);
      const [left, right] = pair.answer_bytes;
      const longer = left === right ? null : left > right ? 'baseline' : 'candidate';
      return { ...pair, preference: winner, longer_preferred: longer && ['baseline', 'candidate'].includes(winner) ? winner === longer : null };
    }), host_reviewed_observations_only: true, causal_effect_claim: false, application_authorized: false };
}
