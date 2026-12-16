import { annotationsFor, exact, keyOf, refOf, validate } from './decision-input.mjs';
import { name, requireValue } from './sources.mjs';

const unique = xs => [...new Set(xs)];
const context = via => ['context','related'].includes(via);
const labels = { upstream:'上流', constraint:'制約', context:'背景', related:'関連', supersedes:'置換元' };
export const label = r => [r.namespace, r.kind, r.artifact_id, r.item_id].filter(Boolean).join(' / ')
  + ' @' + (r.observed_revision ?? r.revision ?? '?');

function graph({ rows, trace }) {
  const neighbors = new Map([...rows.keys()].map(k => [k, []]));
  const replaced = new Set();
  const unavailable = new Set(trace.projects.filter(p => p.state !== 'available').map(p => p.namespace));
  function state(r) {
    const day = trace.as_of;
    if (unavailable.has(r.namespace) || r.external_index || r.qualified || !r.revision) return 'unknown';
    if (['superseded','rejected','retired','deprecated'].includes(r.status) || replaced.has(r.key) ||
      r.effective_until <= day || [r.created_at,r.decided_at,r.effective_from].some(d => d > day)) return 'inactive';
    if (!['accepted','active'].includes(r.status) || r.updated_at > day ||
      Object.values(r.matrix).some(s => ['inactive','unknown'].includes(s))) return 'unknown';
    return 'active';
  }
  for (const row of rows.values()) for (const l of row.links) {
    const other = rows.get(l.key);
    if (!other) continue;
    const via = l.relation;
    const current = !!l.observed_revision && other.revision === l.observed_revision;
    if (via === 'supersedes' && current && state(row) === 'active') replaced.add(other.key);
    neighbors.get(row.key).push({ via, current, direction:'forward', row:other });
    neighbors.get(other.key).push({ via, current, direction:'reverse', row });
  }
  return { neighbors, state };
}

// Follow consumers first. Each consumer may have additional bases. Never walk
// back down from such a basis into a sibling feature. Keep distinct incoming
// edges, but expand each (origin, direction, evidence class, vertex) only once.
function paths(start, { neighbors, state }, gaps) {
  const queue = [{ row:start, path:[], direction:'reverse', background:false, uncertain:state(start) !== 'active' }];
  const expanded = new Set(), results = [];
  for (const step of queue) {
    const { row, path, direction, background, uncertain } = step;
    const tag = JSON.stringify([row.key, direction, background, uncertain]);
    results.push(step);
    if (expanded.has(tag)) continue;
    expanded.add(tag);
    for (const edge of neighbors.get(row.key)) {
      if (direction === 'forward' && edge.direction === 'reverse') continue;
      const next = edge.row;
      if (!next.revision) {
        gaps.add('版が不明なため経路を確定できません　' + label(next));
        continue;
      }
      if (next.key === start.key || path.some(p => keyOf(p.to) === next.key)) continue;
      queue.push({ row:next, direction:edge.direction,
        path:[...path, { via:edge.via, direction:edge.direction, to:refOf(next) }],
        background:background || context(edge.via),
        uncertain:uncertain || !edge.current || state(next) !== 'active' });
    }
  }
  return results;
}

function candidate(start, step) {
  const { row, path, background, uncertain } = step;
  const gaps = [...row.gaps];
  for (const check of row.checks) {
    if (check.observed_revision && check.observed_revision !== row.revision)
      gaps.push(check.path + ':' + check.line + ' は旧版または別版を参照（検査 ' + check.observed_revision + '、対象 ' + row.revision + '）');
  }
  if (uncertain) gaps.push('経路に未確認の版、適用期間、採択状態または取得範囲があります');
  if (!background && !row.authority) gaps.push('変更の決定権は未確認です');
  const recheck = row.checks.map(c => [c.namespace, c.path + ':' + c.line, c.selector, c.status].join(' · '));
  const reason = background ? '背景・関連資料です。この経路だけでは改訂や承認を求めません。'
    : path.length === 0 ? '照会の起点です。変更の必要性は未確認です。'
    : path.at(-1).direction === 'forward' ? '参照先の条件と採用理由を確認します。'
    : '参照元への影響と検査内容を確認します。';
  return { subject:refOf(row), start:refOf(start), path, action:'inspect',
    decision:background ? 'no_new_decision' : 'unresolved', reason,
    recheck:unique(recheck), assessments:[],
    gaps:unique([...gaps, ...(!background && row.authority ? ['決定が必要か、委任範囲を含めて確認してください'] : [])]) };
}

export function explain(snapshot, { change, ref, notes, query_fingerprint }) {
  const { trace, rows, blocked } = snapshot;
  if (change) {
    validate('change', change);
    requireValue(change.source_fingerprint === trace.source_fingerprint, '追跡入力の識別値が一致しません');
    requireValue(trace.as_of === change.as_of, '基準日が一致しません');
    name(change.case_id);
  }
  const deltas = change?.deltas ?? [{ subject:ref }];
  const gaps = [...trace.issues, ...blocked].map(i => [i.namespace, i.code, i.message].filter(Boolean).join(' · '));
  const annotations = annotationsFor(snapshot, notes, gaps);
  const unknown = new Set(gaps);
  const index = graph(snapshot);
  const entries = new Map();
  for (const delta of deltas) {
    const start = exact(rows, delta.subject);
    for (const step of paths(start, index, unknown)) {
      const entry = candidate(start, step);
      entries.set(JSON.stringify(entry), entry);
    }
  }
  const impact = {
    contract:'ask.decision-impact@0.1.0', case_id:change?.case_id ?? 'explain',
    as_of:trace.as_of, source_fingerprint:trace.source_fingerprint,
    coverage:unknown.size || [...entries.values()].some(e => e.gaps.length) ? 'partial' : 'scoped',
    entries:[...entries.values()], gaps:[...unknown],
  };
  validate('impact', impact);
  return { query_fingerprint, change, impact, annotations, trace };
}

export function pathText(entry) {
  return [label(entry.start), ...entry.path.map(s => (s.direction === 'reverse' ? '← ' : '→ ')
    + labels[s.via] + ' ' + label(s.to))].join('  ');
}
