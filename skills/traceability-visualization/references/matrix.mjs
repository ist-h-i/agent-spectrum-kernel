import { original } from './language.mjs';
import { isDeepStrictEqual } from 'node:util';
import { date, fields, hash, list, name, readProject, record, requireValue, reason } from './sources.mjs';

const tuple = (...parts) => JSON.stringify(parts);
const keyOf = (r) => tuple(r.namespace, r.kind, r.artifact_id, r.item_id);
const label = (r) => [r.namespace, r.kind, r.artifact_id, r.item_id].filter(Boolean).join(' / ');
const order = (a,b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
const accepted = (r) => !r.external_index && !r.qualified && ['accepted','active'].includes(r.status);
const inactive = (r, asOf) => ['superseded','deprecated','retired','rejected'].includes(r.status)
  || r.effective_until <= asOf || r.effective_from > asOf || r.decided_at > asOf || r.created_at > asOf;
const needsCheck = (row) => !['adr','user_order'].includes(row.kind) || row.enforcement === 'required';
const problem = {
  failed: '失敗', unknown: '入力または根拠が不明', stale: '版・入力・適用期間を再確認',
  skipped: 'スキップ', not_run: '未実行', unverified: '実行証拠なし', missing: '検査との対応なし'
};

function observations(scopes, fingerprint, asOf, issues, msg) {
  const runs = new Map();
  for (const { runs: files, project } of scopes) for (const { run, path } of files) {
    const { namespace } = project;
    try {
      fields(run, ['namespace','source_fingerprint','run_id','environment','command','executed_at','results']);
      requireValue(run.namespace === namespace, '実行元が一致しない');
      const { run_id, environment, command, executed_at } = run;
      const evidence = { path, run_id, environment, command, executed_at };
      Object.values(evidence).forEach(name);
      requireValue(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/u.test(executed_at)
        && Number.isFinite(Date.parse(executed_at)), '実行時刻はUTCが必要');
      const day = date(executed_at.slice(0,10));
      const stale = name(run.source_fingerprint) !== fingerprint || day > asOf;
      requireValue(list(run.results).length, '実行結果が空');
      for (const result of run.results) {
        fields(result, ['path','selector','status']);
        const key = tuple(namespace, name(result.path), name(result.selector));
        requireValue(['passed','failed','skipped','not_run'].includes(result.status), '実行状態が不正');
        if (runs.has(key)) {
          runs.set(key, { status:'unknown' });
          issues.push({ namespace, code:'ambiguous_run', message: msg(ui => ui('実行結果が重複') + ' ' + key) });
        } else runs.set(key, { status: stale ? 'stale' : result.status, evidence:{ ...evidence, result:result.status } });
      }
    } catch (error) {
      project.state = 'unavailable';
      issues.push({ namespace, code: 'evidence', message: msg(ui => path + ' ' + reason(error,ui)) });
    }
  }
  return runs;
}

function catalog(scopes, issues, msg) {
  const map = new Map(), ambiguous = new Set();
  const versions = new Map();
  const documentKey = (r) => tuple(r.namespace, r.kind, r.artifact_id);
  for (const { records } of scopes) for (const { row, fromTest } of records) {
    row.key = keyOf(row);
    const doc = documentKey(row);
    if (!versions.has(doc)) versions.set(doc, new Set());
    versions.get(doc).add(row.revision);
    const previous = map.get(row.key);
    if (!previous) map.set(row.key, { row, fromTest });
    else if (!fromTest || !previous.fromTest || !sameItem(previous.row, row)) {
      ambiguous.add(row.key);
      issues.push({ namespace:row.namespace, code:'duplicate',
        message:msg(ui => ui('正本が重複') + ' ' + label(row) + ' (' + previous.row.source.path + ', ' + row.source.path + ')') });
    }
  }
  // Conflicting records must not take part in resolution, even when one
  // candidate happens to have the expected revision.
  for (const [doc, revisions] of versions) if (revisions.size > 1)
    issues.push({ code:'conflicting_revisions', message:msg(ui => ui('現行版が複数ある資料') + ' ' + doc) });
  for (const [key, { row }] of map) if (ambiguous.has(key) || versions.get(documentKey(row)).size > 1) map.delete(key);
  const rows = [...map.values()].map((entry) => entry.row).sort(order);
  function lookup(ref) {
    if (ref.kind) return map.get(keyOf(ref))?.row;
    const candidates = rows.filter((r) => r.namespace === ref.namespace &&
      r.artifact_id === ref.artifact_id && r.item_id === ref.item_id);
    if (candidates.length === 1) return candidates[0];
  }
  return { rows, lookup };
}

// A test-owned item can have different case names and locations. Its
// governing metadata and dependencies must still describe the same item.
function sameItem(a, b) {
  const metadata = ({ source, title, ...rest }) => rest;
  return isDeepStrictEqual(metadata(a), metadata(b));
}

function resolveLinks(rows, lookup, issues, asOf, missing, msg) {
  const invalid = new Map(), dependents = new Map(), retired = new Set();
  // A known version mismatch cannot resolve a separate missing or uncertain basis.
  function markStale(key) {
    if (!invalid.has(key)) invalid.set(key, 'stale');
  }
  function warn(row, code, message) {
    row.gaps.push(message);
    issues.push({ namespace:row.namespace, code, message:msg(ui => label(row) + ' ' + ui(message)) });
  }
  for (const row of rows) {
    row.links = row.links.map(({ relation, ref }) => {
      const parent = lookup(ref);
      const link = { relation, label:label(ref), observed_revision:ref.observed_revision };
      if (!parent) {
        warn(row, 'unresolved', msg(ui => ui('参照先が不明') + ' ' + link.label));
        invalid.set(row.key, 'unknown');
        return link;
      }
      link.key = parent.key;
      if (!dependents.has(parent.key)) dependents.set(parent.key, new Set());
      dependents.get(parent.key).add(row.key);
      if (ref.observed_revision !== undefined && ref.observed_revision !== parent.revision) {
        warn(row, 'revision', msg(ui => ui('参照先の版が不一致') + ' ' + link.label));
        markStale(row.key);
      } else if (relation === 'supersedes' && accepted(row) && !inactive(row, asOf) && !missing.has(row.namespace)) {
        if (accepted(parent) && !inactive(parent, asOf))
          warn(parent, 'conflict', msg(ui => ui('置換元の状態を確認') + ' ' + label(row)));
        if (!ref.observed_revision || !row.revision || row.updated_at > asOf) {
          // Recheck dependent evidence without declaring the earlier rule inactive.
          warn(row, 'unconfirmed_replacement', msg(ui => ui('置換の版と更新日を確認') + ' ' + link.label));
          invalid.set(row.key, 'unknown');
          markStale(parent.key);
        } else retired.add(parent.key);
      }
      if (['constraint','upstream'].includes(relation) && !ref.observed_revision) {
        const message = msg(ui => ui('版を指定していない参照') + ' ' + link.label);
        if (row.kind === 'adr' && !row.revision) row.gaps.push(message);
        else warn(row, 'incomplete_ref', message);
        invalid.set(row.key, 'unknown');
      }
      return link;
    });
  }
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const visited = new Set(), visiting = new Set(), validFrom = new Map();
  function resolve(row) {
    if (visited.has(row.key)) return invalid.get(row.key);
    if (visiting.has(row.key)) {
      warn(row, 'cycle', msg('上流参照が循環'));
      return 'unknown';
    }
    visiting.add(row.key);
    const starts = [row.created_at, row.decided_at, row.effective_from, row.updated_at];
    for (const link of row.links) {
      if (!link.key || !['upstream','constraint'].includes(link.relation)) continue;
      const parent = byKey.get(link.key);
      const state = resolve(parent);
      starts.push(validFrom.get(parent.key));
      if (state) {
        row.gaps.push(msg(ui => ui('上流の状態を確認') + ' ' + link.label));
        if (state === 'unknown') invalid.set(row.key, 'unknown');
        else markStale(row.key);
      }
    }
    visiting.delete(row.key);
    visited.add(row.key);
    validFrom.set(row.key, starts.filter(Boolean).sort().at(-1));
    if (retired.has(row.key) || inactive(row, asOf)) invalid.set(row.key, 'inactive');
    else if (!accepted(row) || missing.has(row.namespace)) {
      invalid.set(row.key, 'unknown');
      if (row.qualified) row.gaps.push(msg('採択の条件と適用範囲を原文で確認'));
      else if (!row.external_index && !accepted(row)) row.gaps.push(msg(row.status === 'unknown' ? '状態が不明' : '合意を確認'));
    }
    if (row.kind === 'user_order' && ![...(dependents.get(row.key) ?? [])].some((key) =>
      byKey.get(key).kind === 'requirement' && byKey.get(key).links.some((l) => l.key === row.key && l.relation === 'upstream')))
      row.gaps.push(msg('後続の要件との紐付けなし'));
    if (row.review_due && row.review_due <= asOf && invalid.get(row.key) !== 'inactive')
      row.gaps.push(msg(ui => ui('見直し期限') + ' ' + row.review_due));
    return invalid.get(row.key);
  }
  for (const row of rows) resolve(row);
  return { invalid, dependents, validFrom };
}

function connectChecks(scopes, lookup, observations, issues, validFrom, msg) {
  const used = new Set();
  for (const { checks, project, sources, contexts } of scopes) {
    const { namespace } = project;
    for (const { path, ref, claim, elements } of contexts) {
      const row = lookup(ref);
      if (!row || !ref.observed_revision || row.revision !== ref.observed_revision) {
        issues.push({ namespace, code:'model_ref', message:msg(ui => path + ' ' + claim + ' ' + ui('の仕様参照を確認') + ' ' + label(ref)) });
        continue;
      }
      const context = ['構造モデル（参考）', path, claim, ...elements].join(' / ');
      row.note = [row.note, context].filter(Boolean).join(' · ');
    }
    for (const { ref, check } of checks) {
      const row = lookup(ref);
      const location = check.path + ':' + check.line;
      if (!row) {
        issues.push({ namespace, code:'orphan', message:msg(ui => location + ' ' + ui('参照先が不明') + ' ' + label(ref)) });
        continue;
      }
      const id = tuple(namespace, check.path, check.selector);
      used.add(id);
      const run = observations.get(id);
      check.observed_revision = ref.observed_revision;
      check.status = run?.status ?? 'unverified';
      if (run?.evidence) check.evidence = run.evidence;
      if (row.external_index) {
        check.status = 'unknown';
      } else if (!ref.observed_revision || !row.revision || !ref.kind) {
        check.status = 'unknown';
        row.gaps.push(msg(ui => ui('検査の参照種別または版なし') + ' ' + location));
        issues.push({ namespace, code:'incomplete_ref', message:msg(ui => location + ' ' + ui('検査の参照種別または版なし') + ' ' + label(row)) });
      } else if (row.revision !== ref.observed_revision) {
        check.status = 'stale';
        issues.push({ namespace, code:'revision', message:msg(ui => location + ' ' + ui('検査の参照版が不一致') + ' ' + label(row)) });
      } else if (check.status === 'passed' && (!sources.some(([role]) => role === 'inputs') ||
        validFrom.get(row.key) > check.evidence.executed_at.slice(0,10))) {
        check.status = 'unverified';
        row.gaps.push(msg(ui => ui('実装入力の指定または適用後の再検証が必要') + ' ' + location));
      }
      row.checks.push(check);
    }
  }
  for (const key of observations.keys()) if (!used.has(key))
    issues.push({ code:'unmatched_result', message:msg(ui => ui('検査の定義が見つからない') + ' ' + key) });
}

function matrix(rows, invalid, missing, issues, msg) {
  const columns = new Set();
  for (const row of rows) {
    const targets = new Set(row.applies_to);
    for (const check of row.checks) {
      if (row.applies_to.length && !row.applies_to.includes(check.target)) {
        row.gaps.push(msg(ui => ui('適用範囲外の検査') + ' ' + check.target));
        check.status = 'unknown';
        issues.push({ namespace:row.namespace, code:'scope', message:msg(ui => label(row) + ' ' + ui('対象外') + ' ' + check.target) });
      }
      targets.add(check.target);
    }
    if (!targets.size && needsCheck(row)) row.gaps.push(msg('適用先の指定なし'));
    row.matrix = Object.create(null);
    for (const target of targets) {
      columns.add(target);
      const checks = row.checks.filter((c) => c.target === target);
      let cell = invalid.get(row.key);
      if ((!cell || cell === 'stale') &&
        (missing.has(row.namespace) || missing.has(target) || checks.some((c) => missing.has(c.namespace))))
        cell = 'unknown';
      // The actual runner outcome remains available separately in evidence.
      if (cell) for (const check of checks) if (check.status === 'passed') check.status = cell;
      if (!cell && checks.length)
        cell = checks.every((c) => c.status === 'passed') ? 'passed'
          : Object.keys(problem).find((s) => checks.some((c) => c.status === s)) ?? 'unknown';
      if (!cell) cell = needsCheck(row) ? 'missing' : 'applicable';
      row.matrix[target] = cell;
      if (problem[cell]) row.gaps.push(msg(ui => target + ' · ' + ui(problem[cell])));
    }
  }
  return [...columns].sort();
}

function impact(changes, scopes, rows, dependents, issues, msg) {
  const result = new Set();
  for (const change of changes) {
    const pos = change.indexOf(':');
    requireValue(pos > 0 && pos < change.length - 1, '--changed namespace:path');
    const namespace = change.slice(0,pos), path = change.slice(pos + 1);
    const scope = scopes.find((s) => s.project.namespace === namespace);
    const whole = scope?.sources.some(([role,p]) => ['inputs','models','indexes'].includes(role) && p === path);
    const matches = rows.filter((row) => (row.namespace === namespace && (whole || row.source.path === path)) ||
      (whole && (row.applies_to.includes(namespace) || row.checks.some((c) => c.target === namespace))) ||
      row.checks.some((c) => c.namespace === namespace && (whole || c.path === path)));
    if (!matches.length) issues.push({ namespace, code:'unmapped', message:msg(ui => ui('影響範囲が不明') + ' ' + path) });
    for (const row of matches) result.add(row.key);
  }
  for (const key of result) for (const next of dependents.get(key) ?? []) result.add(next);
  return [...result].sort();
}

// Only proposed creations can be coalesced. Duplicate sources in the actual
// project remain errors, even if their text happens to be identical.
function previewAdditions(scopes, additions, issues, msg) {
  return list(additions).map((proposal, index) => {
    fields(proposal, ['namespace','record']);
    const scope = scopes.find(s => s.project.namespace === proposal.namespace);
    requireValue(scope && scope.project.state === 'available', '作成対象の名前空間を確認してください');
    const row = record(proposal.record, proposal.namespace, { path:'<proposal>', pointer:'/' + index });
    const matches = scope.records.filter(e => keyOf(e.row) === keyOf(row));
    const definition = ({source, ...data}) => data;
    let action = 'add';
    if (matches.length) {
      const unique = matches.length === 1 || matches.every(e => e.fromTest && sameItem(e.row, matches[0].row));
      action = unique && matches.some(e => isDeepStrictEqual(definition(e.row), definition(row))) ? 'reuse' : 'conflict';
    } else if (proposal.record.title && scope.records.some(e => e.row.kind === row.kind && e.row.title === row.title)) {
      action = 'review';
    }
    if (action === 'add') scope.records.push({ row });
    if (action === 'conflict' || action === 'review')
      issues.push({namespace:row.namespace,code:action,message:msg(ui => ui('責務と名称を確認') + ' ' + label(row))});
    return { index, action, key:keyOf(row) };
  });
}

export function build(profile, base, { asOf, changes = [], additions, onScope, msg = original }) {
  fields(profile, ['title','projects']);
  date(asOf);
  const issues = [];
  const scopes = list(profile.projects).map((config) => readProject(config, base, issues, msg));
  if (onScope) scopes.forEach(onScope);
  const projects = scopes.map((s) => s.project);
  requireValue(projects.length && new Set(projects.map((p) => p.namespace)).size === projects.length,
    '一意な名前空間のプロジェクトが必要');
  const preview = additions === undefined ? undefined : previewAdditions(scopes, additions, issues, msg);
  const sources = projects.map(p => p.fingerprint);
  const source_fingerprint = preview ? hash(tuple('ask.traceability/preview', sources, additions))
    : hash(tuple('ask.traceability/2', sources));
  const results = observations(scopes, source_fingerprint, asOf, issues, msg);
  const { rows, lookup } = catalog(scopes, issues, msg);
  const missing = new Set(projects.filter((p) => p.state !== 'available').map((p) => p.namespace));
  const { invalid, dependents, validFrom } = resolveLinks(rows, lookup, issues, asOf, missing, msg);
  connectChecks(scopes, lookup, results, issues, validFrom, msg);
  const targets = matrix(rows, invalid, missing, issues, msg);
  const report = { format_version:'2.0', title:name(profile.title ?? '要求・設計と検証の対応'), as_of:asOf,
    projects, targets, records:rows, issues, source_fingerprint };
  if (preview) report.additions = preview;
  if (changes.length) report.impact = impact(changes, scopes, rows, dependents, issues, msg);
  report.fingerprint = hash(JSON.stringify(report));
  return report;
}
