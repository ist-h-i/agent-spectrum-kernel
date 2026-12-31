// Read trusted, local owner records. A decision can justify a proposal, never grant write access.
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { graph } from './decision-graph.mjs';
import { checkSource, inputReader, keyOf, refOf, snapshot } from './decision-input.mjs';
import { date, fields, hash, list, name, reference, requireValue, revision } from './sources.mjs';
import { prerequisites, readTopics } from './topics.mjs';

const owners = { business:'requirement', behavior:'specification', architecture:'adr' };
function validateRecord(r) {
  fields(r,['topic_id','revision','evidence_ref','origin','proposer','kind','concern','decider','delegation_ref',
    'scope','effective_from','effective_until','statement','example','exceptions','revisit','target','source','field','from']);
  for (const key of ['topic_id','evidence_ref','origin','proposer','kind','decider','scope','statement','revisit','from']) name(r[key]);
  revision(r.revision);
  if (r.delegation_ref !== undefined) name(r.delegation_ref);
  date(r.effective_from);
  if (r.effective_until !== undefined) requireValue(date(r.effective_until) > r.effective_from,'適用期間が不正です');
  fields(r.example,['input','expected']);
  for (const k of ['input','expected']) requireValue(Object.hasOwn(r.example,k),'入力と期待する結果が必要です');
  requireValue(Array.isArray(r.exceptions),'例外の有無を明記してください');
  r.exceptions.forEach(name);
  reference(r.target);
  revision(r.target.observed_revision);
  requireValue(Object.hasOwn(owners,r.concern) && owners[r.concern] === r.target.kind,'判断を管理する正本が異なります');
  fields(r.source,['namespace','path','anchor','sha256']);
  for (const k of ['namespace','path','anchor','sha256']) name(r.source[k]);
  requireValue(['title','note'].includes(r.field),'変更できるのは対象の記述だけです');
}

// Progress edits retain the adoption date. A different selection
// requires reopening the topic, even if the text matches.
function adoption(topic) {
  if (topic.state !== 'decided') return;
  let selected = topic;
  for (const prior of (topic.history ?? []).toReversed()) {
    if (prior.state !== 'decided') break;
    selected = prior;
  }
  return selected;
}

function authorized(row, topic, r, delegations) {
  if (!row.authority || topic.decider !== r.decider) return false;
  if (!r.delegation_ref) return row.authority === r.decider;
  const d = delegations.get(r.delegation_ref);
  return d && d.issuer === row.authority && d.decider === r.decider && d.scope === r.scope &&
    d.from <= topic.selected.at && topic.selected.at < d.until && isDeepStrictEqual(d.target,r.target);
}

function assess(data, index, topic, r, delegations) {
  const row = data.rows.get(keyOf(r.target));
  const reason = topic?.revision === r.revision ? topic.reason : topic?.history?.find(e => e.revision === r.revision)?.reason;
  const result = { ...r, reason, decision:'waiting', reflection:'held',
    implementation:'unknown', implementation_refs:[], verification:'unknown', checks:row?.checks ?? [], withdrawals:[], gaps:[] };
  const hold = message => { result.gaps.push(message); return result; };
  // Inspect both competing selections on the same original revision, even
  // when the next version already contains one of them. Other stale links block.
  const advanced = row?.revision === r.target.observed_revision + 1;
  const blocked = topic?.gaps.some(gap => gap !== 'stale_ref' || !advanced ||
    topic.links.some(link => link.gap === gap && !isDeepStrictEqual(link.ref,r.target)));
  if (!topic || topic.kind === 'investigation' || topic.selected?.revision !== r.revision || blocked ||
    topic.scope !== r.scope || topic.at > data.trace.as_of || !topic.evidence_refs.includes(r.evidence_ref) ||
    (topic.proposal_origin && topic.proposal_origin !== r.origin) || r.evidence_ref === r.origin || r.kind !== 'selection')
    return hold('同じ論点・版・範囲での明示的な選択を確認してください');
  if (topic.reflection === 'not_needed' && r.to !== r.from) return hold('変更不要の記録と採択内容が一致しません');
  if (r.effective_from > data.trace.as_of || r.effective_until <= data.trace.as_of) {
    result.decision = 'not_effective';
    return hold('基準日は適用期間外です');
  }
  if (index.state(row) !== 'active' || !isDeepStrictEqual(row.applies_to,[r.scope]) ||
    !authorized(row,topic,r,delegations)) return hold('現行の正本と選択時の決定権・委任範囲を確認してください');
  if (row.source.path !== r.source.path || row.namespace !== r.source.namespace) return hold('対象の正本が異なります');
  result.current = refOf(row);
  result.current_value = row[r.field];
  // A new revision with the selected value proves current coverage, not who changed it.
  if (advanced && row[r.field] === r.to && r.from !== r.to) {
    result.decision = 'decided';
    result.reflection = 'reflected';
    return result;
  }
  if (row.revision !== r.target.observed_revision || row[r.field] !== r.from) return hold('対象版または原文が変わりました');
  try { checkSource(data,row,r.source); }
  catch (error) { return hold(error.message); }
  result.decision = 'decided';
  result.reflection = r.from === r.to ? 'not_required' : 'proposed';
  return result;
}

function handoff(entry, byId, scopes, data) {
  if (entry.decision !== 'decided') return;
  const topic = byId.get(entry.topic_id);
  for (const topic_id of topic.replaces ?? []) {
    const branch = byId.get(topic_id);
    if (!branch || branch.scope !== entry.scope || branch.gaps.length || ['decided','withdrawn'].includes(branch.state)) continue;
    const needed = [...byId.values()].some(t => t.state !== 'withdrawn' && t.waiting_for.includes(topic_id));
    if (!needed) entry.withdrawals.push({topic_id,revision:branch.revision,reason:entry.reason});
  }
  if (!['reflected','not_required'].includes(entry.reflection)) return;
  const row = data.rows.get(keyOf(entry.current));
  // An implementation binding locates code. Only matching execution evidence
  // can show that checks ran against this version after the decision took effect.
  for (const {bindings,project,sources} of scopes) {
    if (project.state !== 'available') continue;
    for (const binding of bindings) {
      if (!isDeepStrictEqual(binding?.ref,entry.current)) continue;
      const source = sources.find(([role,path]) => role === 'inputs' && path === binding.path);
      if (source) entry.implementation_refs.push({namespace:project.namespace,path:source[1],sha256:source[2]});
    }
  }
  if (entry.implementation_refs.length) entry.implementation = 'linked';
  if (row.checks.length && row.checks.every(c => c.observed_revision === row.revision &&
    c.evidence?.executed_at.slice(0,10) >= entry.effective_from && c.evidence.executed_at.slice(0,10) >= topic.selected.at))
    entry.verification = row.matrix[entry.scope];
}

export function proposeDecisions({profile,topics,decisions,asOf}) {
  const { read, identify } = inputReader();
  const scopes = [];
  const data = snapshot(profile,asOf,[],read,scope => scopes.push(scope));
  const index = graph(data);
  const source = readTopics(topics,data,{scopes});
  const byId = new Map(source.entries.map(t => [t.topic_id,{...t,selected:adoption(t)}]));
  const doc = read(decisions);
  fields(doc,['contract','delegations','records']);
  requireValue(doc.contract === 'ask.decision-records@1.0.0','決定記録の形式が異なります');
  const delegations = new Map();
  for (const d of list(doc.delegations)) {
    fields(d,['ref','issuer','decider','scope','from','until','target']);
    reference(d.target);
    revision(d.target.observed_revision);
    for (const k of ['issuer','decider','scope']) name(d[k]);
    requireValue(!delegations.has(name(d.ref)) && date(d.from) < date(d.until),'委任の重複または期間の誤りがあります');
    delegations.set(d.ref,d);
  }
  const entries = [];
  const groups = new Map();
  const fingerprint = identify(data,[asOf,source.topic_fingerprint]);
  requireValue(Array.isArray(doc.records),'決定記録の一覧が必要です');
  for (const r of doc.records) {
    validateRecord(r);
    if (entries.some(e => isDeepStrictEqual(e.record,r))) continue;
    // Never accept a second, independently expanded wording for the patch.
    const entry = assess(data,index,byId.get(r.topic_id),{...r,to:r.statement},delegations);
    entries.push({ record:r, entry });
    // Establish authority and identity before comparing choices. A stale
    // digest forbids a write but cannot settle a disagreement in its favor.
    if (!entry.current || ![r.target.observed_revision,r.target.observed_revision + 1].includes(entry.current.observed_revision)) continue;
    const key = JSON.stringify([keyOf(r.target),r.target.observed_revision,r.field,r.scope]);
    const group = groups.get(key) ?? [];
    group.push(entry);
    groups.set(key,group);
  }
  for (const group of groups.values()) {
    if (group.every(e => e.to === group[0].to && isDeepStrictEqual(e.example,group[0].example)
      && isDeepStrictEqual(e.exceptions,group[0].exceptions))) continue;
    for (const e of group) {
      e.decision = 'conflict';
      e.reflection = 'held';
      e.gaps.push('同じ範囲の決定が一致しません');
    }
  }
  const gaps = [...source.gaps];
  const supported = new Set();
  for (const topic of byId.values()) {
    if (!topic.selected || topic.kind === 'investigation') continue;
    const current = entries.filter(({record:r}) => r.topic_id === topic.topic_id &&
      r.revision === topic.selected.revision && topic.evidence_refs.includes(r.evidence_ref));
    if (!current.length) gaps.push('決定の原典が未登録です　' + topic.topic_id + '@' + topic.selected.revision);
    else if (current.every(({entry}) => entry.decision === 'decided')) supported.add(topic.topic_id);
  }
  const waitingFor = prerequisites(source.entries,t =>
    t.kind === 'investigation' ? !t.gaps.length : supported.has(t.topic_id));
  for (const {entry} of entries) {
    if (entry.decision !== 'decided') continue;
    const pending = waitingFor(byId.get(entry.topic_id));
    if (pending.length) {
      entry.decision = 'waiting';
      entry.reflection = 'held';
      entry.gaps.push('先行する判断を確認してください　' + pending.join('、'));
    } else handoff(entry,byId,scopes,data);
  }
  return { as_of:asOf, source_fingerprint:data.trace.source_fingerprint, topic_fingerprint:source.topic_fingerprint,
    gaps, entries:entries.map(({record,entry}) => ({ ...entry,
      fingerprint:hash(JSON.stringify([fingerprint,record])) })) };
}

// Only the owner can supply a writer. It must compare the source digest, version,
// and old value atomically, or abort. A callback failure may leave an unknown outcome.
export function applyDecision(config, fingerprint, authorizedCompareAndSwap) {
  requireValue(typeof authorizedCompareAndSwap === 'function','正本の書き込み権限が必要です');
  const entry = proposeDecisions(config).entries.find(e => e.fingerprint === fingerprint);
  requireValue(entry?.reflection === 'proposed','原文・根拠・権限を再確認してください');
  requireValue(authorizedCompareAndSwap(structuredClone(entry)) !== false,'正本の更新が競合しました');
  const current = proposeDecisions(config).entries.find(e => e.evidence_ref === entry.evidence_ref &&
    e.topic_id === entry.topic_id && e.revision === entry.revision && isDeepStrictEqual(e.target,entry.target) &&
    e.field === entry.field && e.to === entry.to);
  requireValue(current?.reflection === 'reflected','反映を確認できません。再試行前に正本を確認してください');
  return current;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const opt = {type:'string'};
    const {values,positionals} = parseArgs({allowPositionals:true,options:{topics:opt,decisions:opt,'as-of':opt}});
    requireValue(positionals.length === 1 && values.topics && values.decisions && values['as-of'],
      'node decision-proposal.mjs projects.json --topics path --decisions records.json --as-of YYYY-MM-DD');
    const result = proposeDecisions({profile:positionals[0],topics:values.topics,decisions:values.decisions,asOf:values['as-of']});
    console.log(JSON.stringify(result,null,2));
  } catch (error) {
    console.error(error instanceof SyntaxError ? 'JSONの記法を確認してください' : error.message);
    process.exitCode = 2;
  }
}
