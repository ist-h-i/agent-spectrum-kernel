import { original } from './language.mjs';
import { isDeepStrictEqual } from 'node:util';
import { annotationsFor, exact, keyOf, refOf, validate } from './decision-input.mjs';
import { applicability, inspectEffects, propose, relationEffect } from './decision-evaluation.mjs';
import { fields, list, name, requireValue } from './sources.mjs';

const unique = xs => [...new Set(xs)];
const context = via => ['context','related'].includes(via);
const labels = { upstream:'上流', constraint:'制約', context:'背景', related:'関連', supersedes:'置換元' };
export const label = r => [r.namespace, r.kind, r.artifact_id, r.item_id].filter(Boolean).join(' / ')
  + ' @' + (r.observed_revision ?? r.revision ?? '?');

export function graph({ rows, trace }) {
  const neighbors = new Map([...rows.keys()].map(k => [k, []]));
  const states = new Map();
  const unavailable = new Set(trace.projects.filter(p => p.state !== 'available').map(p => p.namespace));
  // A stale test does not revoke an agreement. A broken governing reference
  // does block relying on it, including on an ADR with no matrix columns.
  function state(row) {
    if (!row || !row.revision || row.external_index || row.qualified || unavailable.has(row.namespace)) return 'unknown';
    if (states.has(row.key)) return states.get(row.key);
    const day = trace.as_of;
    if (['superseded','rejected','retired','deprecated'].includes(row.status) ||
        row.effective_until <= day || [row.created_at,row.decided_at,row.effective_from].some(d => d > day) ||
        Object.values(row.matrix).includes('inactive')) return 'inactive';
    if (!['accepted','active'].includes(row.status) || row.updated_at > day ||
        Object.values(row.matrix).includes('unknown')) return 'unknown';
    states.set(row.key,'unknown'); // Includes hard-reference cycles.
    for (const link of row.links) {
      if (!['upstream','constraint'].includes(link.relation)) continue;
      const basis = rows.get(link.key);
      if (!basis || basis.revision !== link.observed_revision || state(basis) !== 'active') return 'unknown';
    }
    states.set(row.key,'active');
    return 'active';
  }
  for (const row of rows.values()) for (const l of row.links) {
    const other = rows.get(l.key);
    if (!other) continue;
    const via = l.relation;
    const current = !!l.observed_revision && other.revision === l.observed_revision;
    // Keep former versions out of an active interpretation even without
    // matrix columns. The trace retains conflicts and out-of-scope evidence.
    if (via === 'supersedes' && row.revision && current && ['active','accepted'].includes(row.status)
        && !unavailable.has(row.namespace) && !row.qualified && !(row.effective_until <= trace.as_of)
        && ![row.created_at,row.decided_at,row.effective_from,row.updated_at].some(d => d > trace.as_of))
      states.set(other.key,'inactive');
    const edge = { via, current, declared_revision:l.observed_revision ?? null };
    neighbors.get(row.key).push({ ...edge, direction:'forward', row:other });
    neighbors.get(other.key).push({ ...edge, direction:'reverse', row });
  }
  return { neighbors, state };
}

// Follow consumers first. Each consumer may have additional bases. Never walk
// back down from such a basis into a sibling feature. Keep distinct incoming
// edges, but expand each (origin, direction, evidence class, vertex) only once.
export function paths(start, { neighbors, state }, gaps, classify, follow, msg = original) {
  const queue = [{ row:start, path:[], direction:'reverse', background:false, uncertain:state(start) !== 'active' }];
  const expanded = new Set(), results = [];
  for (const step of queue) {
    const { row, path, direction, uncertain } = step;
    // Carry a blocked interpretation only along this path. A second,
    // independently applicable route to the same item must still be expanded.
    step.effect = step.inherited ?? classify?.(step);
    const inherited = ['conflict','unknown','excluded'].includes(step.effect) ? step.effect : undefined;
    // A premise or alternative can explain a choice without imposing it on
    // further consumers. Keep separate traversals for independent hard paths.
    const background = step.background || (!!follow && ['premise','alternative'].includes(step.effect));
    const tag = JSON.stringify([row.key, direction, background, uncertain, inherited]);
    results.push(step);
    if (expanded.has(tag)) continue;
    expanded.add(tag);
    for (const edge of neighbors.get(row.key)) {
      if (direction === 'forward' && edge.direction === 'reverse') continue;
      const next = edge.row;
      if (follow && !follow(edge)) continue;
      if (!next.revision && !follow) {
        gaps.add(msg(ui => ui('版が不明なため経路を確定できません') + '　' + label(next)));
        continue;
      }
      if (next.key === start.key || path.some(p => keyOf(p.to) === next.key)) continue;
      queue.push({ row:next, direction:edge.direction, inherited,
        path:[...path, { via:edge.via, direction:edge.direction, to:refOf(next),
          ...(follow && !edge.current && { declared_revision:edge.declared_revision }) }],
        background:background || context(edge.via),
        uncertain:uncertain || !edge.current || state(next) !== 'active' });
    }
  }
  return results;
}

function candidate(start, step, evaluating, msg) {
  const { row, path, background, uncertain } = step;
  const gaps = [...row.gaps];
  for (const check of row.checks) {
    if (check.observed_revision && check.observed_revision !== row.revision)
      gaps.push(msg('{0} は旧版または別版を参照（検査 {1}、対象 {2}）',check.path + ':' + check.line,check.observed_revision,row.revision));
  }
  if (uncertain) gaps.push(msg('経路に未確認の版、適用期間、採択状態または取得範囲があります'));
  if (!evaluating && !background) gaps.push(msg(row.authority ?
    '決定が必要か、委任範囲を含めて確認してください' : '変更の決定権は未確認です'));
  const recheck = row.checks.map(c => [c.namespace, c.path + ':' + c.line, c.selector, c.status].join(' · '));
  const reason = background ? '背景・関連資料です。この経路だけでは改訂や承認を求めません。'
    : path.length === 0 ? '照会の起点です。変更の必要性は未確認です。'
    : path.at(-1).direction === 'forward' ? '参照先の条件と採用理由を確認します。'
    : '参照元への影響と検査内容を確認します。';
  return { subject:refOf(row), start:refOf(start), path, action:'inspect',
    decision:background ? 'no_new_decision' : 'unresolved', reason:msg(reason),
    recheck:unique(recheck), assessments:[],
    gaps:unique(gaps) };
}

const problem = (i, msg) => msg(ui => [i.namespace, i.code, ui(i.message)].filter(Boolean).join(' · '));

export function explain(snapshot, { change, ref, notes, observations, query_fingerprint }, before, msg = original) {
  const { trace, rows, blocked } = snapshot;
  if (change) {
    validate('change', change);
    requireValue(change.source_fingerprint === trace.source_fingerprint, '追跡入力の識別値が一致しません');
    requireValue(trace.as_of === change.as_of, '基準日が一致しません');
    name(change.case_id);
  }
  const deltas = change?.deltas ?? [{ subject:ref }];
  const gaps = [...trace.issues, ...blocked].map(i => problem(i,msg));
  const checked = annotationsFor(snapshot, notes, gaps, msg);
  const unknown = new Set(gaps);
  const index = graph(snapshot);
  const annotations = applicability(snapshot, index, notes, checked, unknown, msg);
  const active = trace.records.filter(r => index.state(r) === 'active').map(r => r.key);
  const entries = new Map();
  const historical = new Map();
  for (const delta of deltas) {
    const id = keyOf(delta.subject);
    if (!rows.has(id) && before && (!change || delta.operation === 'remove')) {
      const row = exact(before.rows, delta.subject);
      const e = candidate(row, { row, path:[], uncertain:true },false,msg);
      e.reason = msg('変更前のみ確認できた項目です。削除、重複、取得漏れを区別してください。');
      unknown.add(msg(ui => ui(e.reason) + '　' + label(row)));
      historical.set(id, row);
      entries.set(JSON.stringify(e),e);
      continue;
    }
    const start = exact(rows, delta.subject);
    for (const target of delta.targets ?? []) requireValue(trace.targets.includes(target) ||
      trace.projects.some(p => p.namespace === target), '不明な変更対象 ' + target);
    const classify = change && (step => relationEffect(step, delta, annotations, index, rows));
    for (const step of paths(start, index, unknown, classify, undefined, msg)) {
      const entry = candidate(start, step, !!change, msg);
      if (change) propose(entry, step, delta, msg);
      entries.set(JSON.stringify(entry), entry);
    }
  }
  const effects = change && inspectEffects(snapshot,index,change,observations,[...entries.values()],unknown,msg);
  // Independent observations may make two previously distinct impacts identical.
  // Only collapse the final identical rows. The declared deltas stay in change.
  const assessed = effects ? new Map([...entries.values()].map(e => [JSON.stringify(e),e])) : entries;
  const impact = {
    contract:'ask.decision-impact@0.2.0', case_id:change?.case_id ?? 'explain',
    as_of:trace.as_of, source_fingerprint:trace.source_fingerprint,
    coverage:unknown.size || [...entries.values()].some(e => e.gaps.length) ? 'partial' : 'scoped',
    entries:[...assessed.values()], gaps:[...unknown],
  };
  validate('impact', impact);
  return { query_fingerprint, change, impact, ...(effects && { effects }), annotations, active, trace,
    ...(historical.size ? { historical:[...historical.values()] } : {}) };
}

export function pathText(entry, separator = '  ', ui = key => key) {
  return [label(entry.start), ...entry.path.map(s => (s.direction === 'reverse' ? '← ' : '→ ')
    + ui(labels[s.via]) + ' ' + label(s.to))].join(separator);
}

// Compare resolved edges, including changes in observed revision. A removed
// consumer is only discoverable in the base profile. Keep that evidence apart.
// A comparison may pair identities. The original rows, versions and observed
// edges remain attached to their own snapshot and never pass through an alias.
function renameIndex(pairs, before, after) {
  const forward = new Map(), reverse = new Map(), renamed = [];
  for (const pair of list(pairs)) {
    fields(pair, ['from','to','reason']);
    const { from, to, reason } = pair;
    name(reason);
    const a = exact(before.rows, from), b = exact(after.rows, to);
    requireValue(a.namespace === b.namespace && a.kind === b.kind && !!a.item_id === !!b.item_id &&
      !a.external_index && !b.external_index && !after.declared.has(a.key) && !before.declared.has(b.key) &&
      [before,after].every(s => s.trace.projects.some(p => p.namespace === a.namespace && p.state === 'available')) &&
      !forward.has(a.key) && !reverse.has(b.key), '改名には同じ名前空間・種別で一意の変更前後の組が必要です');
    forward.set(a.key,b);
    reverse.set(b.key,a);
    const identity = ['artifact_id','item_id','key','links','checks','matrix','gaps','source'];
    const changed_fields = unique([...Object.keys(a), ...Object.keys(b)])
      .filter(k => !identity.includes(k) && !isDeepStrictEqual(a[k],b[k])).sort();
    renamed.push({ from, to, reason, changed_fields });
  }
  return { forward, reverse, renamed };
}

function edges(data, keys, mapping = new Map()) {
  const identity = row => refOf({ ...(mapping.get(row.key) ?? row), revision:row.revision });
  const result = new Map();
  for (const row of data.rows.values()) for (const link of row.links) {
    if (!keys.has(row.key)) continue;
    const basis = data.rows.get(link.key);
    const edge = { subject:refOf(row), via:link.relation, observed_revision:link.observed_revision,
      basis:basis ? refOf(basis) : { unresolved:link.label } };
    const aligned = { ...edge, subject:identity(row), basis:basis ? identity(basis) : edge.basis };
    result.set(JSON.stringify(aligned), edge);
  }
  return result;
}

// Compare interpretations independently of changing revisions and hashes.
// A withdrawn or invalidated annotation is not evidence that its basis ended.
function annotationChanges(previous, current) {
  const signature = a => JSON.stringify([keyOf(a.subject), a.via, keyOf(a.basis), a.meaning]);
  const added = [...current], changes = [];
  for (const prior of previous) {
    const i = added.findIndex(note => signature(note) === signature(prior));
    const next = i < 0 ? undefined : added.splice(i,1)[0];
    if (!isDeepStrictEqual(prior,next)) changes.push({ previous:prior, current:next });
  }
  return [...changes,...added.map(current => ({ current }))];
}

export function compare(before, data, result, previousNotes, pairs = [], msg = original) {
  const { forward, reverse, renamed } = renameIndex(pairs, before, data);
  const starts = new Set(result.impact.entries.map(e => keyOf(e.start)));
  const entries = new Map();
  const index = graph(before);
  const problems = [...before.trace.issues,...before.blocked].map(i => problem(i,msg));
  const checked = annotationsFor(before, previousNotes, problems, msg);
  const gaps = new Set(problems);
  const previous = applicability(before, index, previousNotes, checked, gaps, msg);
  for (const key of starts) {
    const start = reverse.get(key) ?? before.rows.get(key);
    if (!start?.revision) { gaps.add(msg(ui => ui('変更前の起点を確認できません') + '　' + key)); continue; }
    for (const step of paths(start, index, gaps, undefined, undefined, msg)) {
      const e = candidate(start, step, false, msg);
      entries.set(JSON.stringify(e), e);
    }
  }
  const keys = new Set([...entries.values(), ...result.impact.entries].map(e => keyOf(e.subject)));
  const old = edges(before, keys, forward), now = edges(data, keys);
  const difference = (a, b) => [...a].filter(([key]) => !b.has(key)).map(([,edge]) => edge);
  result.comparison = {
    ...(renamed.length ? { renamed } : {}),
    previous:{ source_fingerprint:before.trace.source_fingerprint, entries:[...entries.values()],
      gaps:[...gaps], impact:before.trace.impact },
    removed:difference(old,now), added:difference(now,old),
    ...(previousNotes ? { annotations:annotationChanges(previous,result.annotations) } : {}),
  };
  if (gaps.size || result.comparison.removed.length) {
    result.impact.coverage = 'partial';
    result.impact.gaps.push(msg('変更前だけにある参照と収集範囲を確認してください'));
  }
}
