// Read-only navigation. A result points back to the selected sources, never to a cached copy.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { architecture, selectedSkill } from './context-architecture.mjs';
import { annotationsFor, inputReader, keyOf, refOf, regularPath, snapshot } from './decision-input.mjs';
import { applicability, relationEffect } from './decision-evaluation.mjs';
import { graph, paths } from './decision-graph.mjs';
import { fields, hash, kinds, list, name, parseId, reference, requireValue, revision, safe, validateItem } from './sources.mjs';

const axes = ['domain','subject','namespace','kind','layer','path','symbol','ref','spec_ref'];
const operations = ['understand','specification','design','implementation','review','verification'];
const relations = ['constraint','upstream','context','related','supersedes','parent','child','relationship','spec'];
const structure = ['claim','component','container','system','person','relationship'];
const order = ['required','unknown','candidate','background','historical'];
const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0;

function exactRef(ref) {
  reference(ref);
  requireValue(ref.kind && ref.observed_revision, 'kind and observed_revision required');
  return ref;
}

function normalize(input) {
  if ('view' in input) {
    fields(input,['view','operation','namespace','domain','subject','kind','limit','cursor']);
    requireValue(input.view === 'vocabulary' && (input.limit ?? 24) <= 100, 'Invalid vocabulary view or limit');
  } else fields(input,[...axes,'operation','direction','relations','target','mode','limit','cursor']);
  const q = { mode:'auto', direction:operations.slice(0,3).includes(input.operation) ? 'upstream' : 'both', ...input };
  requireValue(operations.includes(q.operation) && ['auto','bulk','selective'].includes(q.mode)
    && ['both','upstream','downstream'].includes(q.direction), 'Unknown operation, mode or direction');
  for (const k of ['domain','subject']) if (k in q) validateItem(q[k]);
  for (const k of ['namespace','layer','target','symbol']) if (k in q) name(q[k]);
  if ('path' in q) safe(q.path);
  if ('kind' in q) requireValue([...kinds,...structure].includes(q.kind), 'Unknown kind');
  if ('relations' in q) requireValue(list(q.relations).every(r => relations.includes(r)), 'Unknown relation');
  if ('ref' in q) exactRef(q.ref);
  if ('spec_ref' in q) {
    requireValue(!q.ref && q.namespace && q.spec_ref?.item_id, 'Use a project and a single spec item');
    fields(q.spec_ref,['artifact_id','item_id','observed_revision']);
    exactRef({ namespace:q.namespace, kind:'specification', ...q.spec_ref });
  }
  if ('limit' in q) revision(q.limit);
  if ('cursor' in q) {
    fields(q.cursor,['offset','fingerprint']);
    revision(q.cursor.offset);
    name(q.cursor.fingerprint);
  }
  return input.view ? input : q;
}

export function locationsFor(scopes, rows, gaps) {
  const result = new Map();
  for (const {project, bindings, sources} of scopes) {
    const inputs = new Set(sources.filter(([role]) => role === 'inputs').map(([,path]) => path));
    for (const binding of list(bindings)) {
      fields(binding,['path','symbol','ref']);
      const { path, symbol, ref } = binding;
      if (symbol !== undefined) name(symbol);
      const key = keyOf(exactRef(ref));
      if (!inputs.has(safe(path)) || rows.get(key)?.revision !== ref.observed_revision) {
        gaps.add('unresolved_binding');
        continue;
      }
      if (!result.has(key)) result.set(key,[]);
      result.get(key).push({namespace:project.namespace, path, symbol});
    }
  }
  return result;
}

function matches(q, row, locations, gaps) {
  const id = parseId(row.artifact_id);
  const ref = q.ref ?? (q.spec_ref && { namespace:q.namespace, kind:'specification', ...q.spec_ref });
  if (ref && keyOf(ref) !== row.key) return false;
  if (ref && row.revision !== ref.observed_revision) {
    gaps.add('revision');
    return false;
  }
  if ((q.kind && row.kind !== q.kind) || (q.domain && id.domain !== q.domain)
    || (q.subject && id.subject !== q.subject)) return false;
  // The namespace of a file or selector may differ from the owner of its subject.
  if (q.path || q.symbol) {
    if (![row.source, ...locations, ...row.checks].some(l =>
      (!q.path || q.path === l.path) && (!q.symbol || q.symbol === (l.symbol ?? l.selector))
      && (!q.namespace || q.namespace === (l.namespace ?? row.namespace)))) return false;
  } else if (q.namespace && row.namespace !== q.namespace) return false;
  if (q.layer && !row.layer) gaps.add('layer_unknown');
  return !q.layer || row.layer === q.layer;
}

export function modelEvidence(row, locations) {
  const { source, status, authority, applies_to, enforcement, priority, criticality, layer, matrix } = row;
  const checks = row.checks.map(({ namespace, path, line, selector, status, observed_revision, target, evidence }) =>
    ({ namespace, path, line, selector, status, observed_revision, target, evidence_path:evidence?.path }));
  const unresolved = row.links.filter(l => !l.key).map(({ relation, label, observed_revision }) =>
    ({ relation, label, observed_revision }));
  return { ref:refOf(row), source, status, authority, applies_to, enforcement, priority, criticality, layer,
    effective_from:row.effective_from, effective_until:row.effective_until, review_due:row.review_due,
    ...(unresolved.length ? {unresolved} : {}),
    ...(row.external_index && { index:row.external_index }), matrix, checks, locations };
}

function classify(step, index, q, gaps) {
  const { row, effect } = step;
  const state = index.state(row);
  if (row.gaps.length) gaps.add('record_gap');
  if (state === 'inactive') {
    if ([row.created_at,row.decided_at,row.effective_from].some(d => d > q.as_of)) {
      gaps.add('future');
      return 'unknown';
    }
    return 'historical';
  }
  if (effect === 'conflict' || effect === 'unknown' || step.uncertain || state !== 'active') {
    gaps.add(effect === 'conflict' ? 'conflict' : 'unconfirmed');
    return 'unknown';
  }
  if (q.target && row.applies_to.length && !row.applies_to.includes(q.target)) {
    gaps.add('out_of_scope');
    return 'background';
  }
  if (step.background || ['excluded','alternative','premise'].includes(effect)
    || step.path.some(s => s.via === 'supersedes')) return 'background';
  if (row.enforcement === 'required' && !row.applies_to.length) {
    gaps.add('scope_unknown');
    return 'unknown';
  }
  return row.enforcement === 'required' ? 'required' : 'candidate';
}

async function resolveEntries(data, scopes, notes, query, gaps) {
  const { rows, trace } = data;
  const q = { ...query, as_of:trace.as_of };
  const index = graph(data);
  const problems = [];
  const checked = annotationsFor(data, notes, problems);
  const unresolved = new Set(problems);
  const annotations = applicability(data, index, notes, checked, unresolved);
  if (unresolved.size) gaps.add('annotation');
  const locations = locationsFor(scopes, rows, gaps);
  const entries = new Map();
  const consumers = new Set();
  const inventory = !axes.some(k => k in q);
  if (inventory) gaps.add('choose_start');

  // Keep distinct paths during evaluation. Emit a single deterministic witness
  // per tuple, retaining mandatory evidence even when a weaker route exists.
  function visit(start, via) {
    const delta = { subject:refOf(start), targets:q.target ? [q.target] : undefined };
    const evaluate = step => relationEffect(step, delta, annotations, index, rows);
    function follow(edge) {
      if (inventory) return false;
      if ((via || q.direction === 'upstream') && edge.direction === 'reverse') return false;
      if ((q.direction === 'downstream' && edge.direction === 'forward') ||
        (q.relations && !q.relations.includes(edge.via))) {
        if (edge.direction === 'forward' && ['constraint','upstream'].includes(edge.via)) gaps.add('filtered_relation');
        return false;
      }
      return true;
    }
    for (const step of paths(start,index,gaps,evaluate,follow)) {
      const {row, path, effect} = step;
      const classification = classify(step,index,q,gaps);
      // Only a current, applicable consumer can seed another model. Background
      // and unconfirmed links must not become governing through a round trip.
      if (!via && (!path.length || step.direction === 'reverse') && ['required','candidate'].includes(classification))
        consumers.add(row.key);
      const reason = path.length ? path.at(-1).via : via ? 'spec' : 'match';
      const entry = { ...modelEvidence(row, locations.get(row.key) ?? []), classification, reason,
        start:via ?? refOf(start), path:via ? [{via:'spec',to:refOf(start)}, ...path] : path, effect };
      const prev = entries.get(row.key);
      if (!prev || order.indexOf(classification) < order.indexOf(prev.classification)
        || (classification === prev.classification && entry.path.length < prev.path.length)) entries.set(row.key,entry);
    }
  }
  for (const row of rows.values()) if (matches(q,row,locations.get(row.key) ?? [],gaps)) visit(row);
  const c4 = await architecture(scopes.flatMap(s => s.models),data,q,consumers);
  for (const gap of c4.gaps) gaps.add(gap);
  // A spec reached through background or stale links can independently
  // govern a selected C4 element. Evaluate that route before ranking it.
  const linked = new Set();
  for (const element of c4.entries) for (const ref of element.spec_refs ?? []) {
    const key = keyOf(ref);
    const origin = element.path[0];
    if (origin?.via === 'spec' && keyOf(origin.from) === key) continue;
    if (!linked.has(key)) visit(rows.get(key), element.ref);
    linked.add(key);
  }
  const all = [...entries.values(), ...c4.entries];
  if (!all.length) gaps.add('no_match');
  all.sort((a,b) => order.indexOf(a.classification) - order.indexOf(b.classification)
    || a.path.length - b.path.length || compare(JSON.stringify(a.ref),JSON.stringify(b.ref)));
  return { all, architecture:c4.fingerprint };
}

// Group only registered roots. Related records are discovered after a term
// is chosen, so a shared dependency cannot introduce a spurious search term.
async function vocabulary(data, scopes, query, gaps) {
  const groups = new Map();
  const { operation, kind } = query;
  function add({namespace, artifact_id, kind:registered}) {
    const {domain,subject} = parseId(artifact_id);
    const key = JSON.stringify([namespace,domain,subject]);
    if (!groups.has(key)) groups.set(key, {
      query:{ operation, namespace, domain, subject, ...(kind && {kind}) }, kinds:new Set(), count:0,
    });
    const group = groups.get(key);
    group.kinds.add(registered);
    group.count++;
  }
  for (const row of data.rows.values()) if (matches(query,row,[],gaps)) add(row);
  const c4 = await architecture(scopes.flatMap(s => s.models),data,query,new Set());
  for (const gap of c4.gaps) gaps.add(gap);
  for (const entry of c4.entries) add(entry.ref);
  const all = [...groups.keys()].sort().map(key => {
    const group = groups.get(key);
    return { ...group, kinds:[...group.kinds].sort() };
  });
  if (!all.length) gaps.add('no_match');
  return { all, architecture:c4.fingerprint };
}

async function collect(file, request, notes, asOf) {
  requireValue(selectedSkill('traceability-visualization'), 'capability_missing: traceability-visualization');
  const { read, identify } = inputReader();
  const { cursor, ...query } = normalize(JSON.parse(readFileSync(regularPath(request),'utf8')));
  const scopes = [];
  const data = snapshot(file, asOf, [], read, scope => scopes.push(scope));
  const gaps = new Set([...data.trace.issues, ...data.blocked].map(i => i.code));
  const terms = query.view === 'vocabulary';
  requireValue(!terms || notes === undefined, 'Use annotations with the selected context query');
  const { all, architecture } = terms ? await vocabulary(data,scopes,query,gaps)
    : await resolveEntries(data, scopes, notes ? read(notes) : undefined, query, gaps);
  const runtime = ['context-query','context-architecture','traceability'].map(n =>
    hash(readFileSync(new URL('./' + n + '.mjs', import.meta.url))));
  const fingerprint = identify(data, [runtime, architecture, query]);
  const offset = cursor?.offset ?? 0;
  const page = n => hash(JSON.stringify([fingerprint,n]));
  requireValue(!cursor || (cursor.fingerprint === page(offset) && offset < all.length), 'stale query; refresh inputs');

  const dense = all.length * 2 >= data.rows.size;
  const small = all.length <= (query.limit ?? 12) && all.length <= 12;
  const uncertain = gaps.size || all.some(e => e.criticality === 'critical' || e.classification === 'unknown');
  const useBulk = dense && small && !uncertain;
  const mode = query.mode === 'auto' ? useBulk ? 'bulk' : 'selective' : query.mode;
  const limit = query.limit ?? (terms ? 24 : mode === 'bulk' ? all.length : 12);
  const entries = all.slice(offset, offset + limit);
  const end = offset + entries.length;
  const next = end < all.length ? { ...query, cursor:{offset:end, fingerprint:page(end)} } : undefined;
  if (next) gaps.add('budget');
  if (offset) gaps.add('continuation');
  const unavailable = data.trace.projects.filter(p => p.state !== 'available').map(p => p.namespace);
  const result = { as_of:asOf, query,
    ...(unavailable.length ? { unavailable } : {}),
    fingerprint, source_fingerprint:data.trace.source_fingerprint, coverage:gaps.size ? 'partial' : 'scoped',
    offset, total:all.length, entries, gaps:[...gaps].sort(), next };
  if (terms) return { contract:'ask.model-vocabulary@1.0.0', ...result };
  const remaining_required = all.slice(end).filter(e => e.classification === 'required').length;
  const selection = query.mode !== 'auto' ? 'explicit' : !small ? 'size' : !dense ? 'sparse' : uncertain ? 'uncertain' : 'dense';
  return { contract:'ask.model-context@1.0.0', ...result, mode, selection, remaining_required };
}

// Re-open both the profile and the query so a changed selector, source, model
// scope or annotation cannot be paired with the previous result.
export async function queryContext(file, request, notes, asOf = new Date().toISOString().slice(0,10)) {
  const result = await collect(file,request,notes,asOf);
  const again = await collect(file,request,notes,asOf);
  requireValue(result.fingerprint === again.fingerprint && result.offset === again.offset, 'stale inputs');
  return result;
}

// Topic progress is an opt-in side input. Do not expand through merely
// related records or count the same ID for every way it was reached.
function topicSelector(input) {
  fields(input,['operation','namespace','layer','path','ref','topic_id','ticket','completed','limit','cursor']);
  const {operation = 'overview',completed,topic_id,ticket,...axes} = input;
  for (const value of [completed,topic_id,ticket]) if (value !== undefined) name(value);
  requireValue([...operations,'checkpoint','overview','completion'].includes(operation)
    && (operation === 'completion') === (completed !== undefined), '論点を照会する作業と先行IDを確認してください');
  if (axes.ref?.model) {
    const {namespace,model,kind,artifact_id} = axes.ref;
    fields(axes.ref,['namespace','model','kind','artifact_id']);
    name(namespace);
    safe(model);
    requireValue(structure.includes(kind) && parseId(artifact_id).kind === kind,'構造モデルの要素を確認してください');
    delete axes.ref;
  }
  normalize({...axes,operation:'design'});
  requireValue(!axes.path || axes.namespace,'変更箇所にはプロジェクト名も必要です');
  return {operation,...input};
}

function selectTopics(entries, query, data, locations, gaps) {
  const {operation,namespace,layer,path,ref,ticket,topic_id,completed} = query;
  const byId = new Map(entries.map(e => [e.topic_id,e]));
  function ready(id) {
    const prior = byId.get(id);
    return prior?.state === 'decided' && !prior.waiting_for.length && !prior.gaps.length && !prior.flags.includes('unassigned');
  }
  // A settled intermediate step can unblock later work when its own
  // prerequisite completes. Do not cross another outstanding decision.
  function followsCompletion(ids) {
    const prior = new Set(ids);
    for (const id of prior) {
      if (id === completed) return true;
      if (ready(id)) for (const upstream of byId.get(id).depends_on ?? []) prior.add(upstream);
    }
    return false;
  }
  function linked(link) {
    if (link.key) return matches(query,data.rows.get(link.key),locations.get(link.key) ?? [],gaps);
    return (!ref || isDeepStrictEqual(ref,link.ref)) && !layer && !link.gap && (!namespace || namespace === link.ref.namespace)
      && (!path || link.source.path === path || link.locations.some(l => l.path === path));
  }
  const selected = [];
  for (const entry of entries) {
    const {state,kind,resume,flags,depends_on = []} = entry;
    if (topic_id && entry.topic_id !== topic_id || ticket && !entry.tickets?.includes(ticket)) continue;
    if (completed && (!ready(completed) || !followsCompletion(depends_on))) continue;
    const {waiting_for} = entry;
    const reached = !resume || Object.entries(resume).every(([k,v]) => query[k] === v);
    const focused = namespace || layer || path || ref;
    const matchesTrigger = resume && !ref && (!namespace || namespace === resume.namespace)
      && (!layer || layer === resume.layer) && (!path || path === resume.path);
    if (focused && !matchesTrigger && !entry.links.some(linked)) continue;
    if (operation === 'checkpoint') {
      const scheduled = resume && reached && !['decided','withdrawn'].includes(state);
      if (!scheduled && !entry.gaps.length && !flags.includes('unassigned') && !flags.includes('missing_related')
        && (!flags.length || ['decided','withdrawn'].includes(state))) continue;
    } else if (operation !== 'overview' && !topic_id && !ticket) {
      if (!reached || state === 'withdrawn') continue;
      if (state === 'decided' && entry.reflection !== 'pending') continue;
    }
    let classification;
    if (entry.gaps.length || flags.includes('unassigned')) classification = 'review';
    else if (state === 'withdrawn' || (state === 'decided' && entry.reflection === 'not_needed')) classification = 'closed';
    else if (waiting_for.length) classification = state === 'decided' ? 'review' : 'later';
    else if (state === 'decided') classification = entry.reflection === 'pending' ? 'pending_reflection' : 'closed';
    else if (state === 'waiting') classification = 'waiting';
    else if (!reached) classification = 'later';
    else if (kind === 'investigation' || state === 'investigating') classification = 'investigate';
    else classification = 'decide';
    selected.push({...entry,classification,waiting_for});
  }
  return selected;
}

// Group the selected work before paging. The first affected row owns the
// summary, never another copy of the prerequisite or its question.
function sharedWaits(selected, topics, page) {
  const byId = new Map(topics.map(t => [t.topic_id,t]));
  const waiting = new Map();
  for (const {topic_id,state,waiting_for,blocks,can_continue} of selected) {
    if (state === 'withdrawn' || state === 'decided') continue;
    // Keep the direct links on each card, but group by the open decision
    // behind a previously settled step. Count a diamond only once per task.
    const pending = new Set(waiting_for);
    for (const id of pending) {
      const prerequisite = byId.get(id);
      if (prerequisite?.state === 'decided' && !prerequisite.gaps.length) {
        for (const upstream of prerequisite.waiting_for) pending.add(upstream);
        continue;
      }
      if (!waiting.has(id)) waiting.set(id,[]);
      waiting.get(id).push({topic_id,blocks,can_continue});
    }
  }
  const shown = new Set(page.map(t => t.topic_id));
  const groups = [];
  for (const prior of topics) {
    const tasks = waiting.get(prior.topic_id);
    if (!tasks || tasks.length < 2 || !shown.has(tasks[0].topic_id)) continue;
    const {topic_id,revision,scope,kind,state,decider,investigator,resume,review_on,checkpoint} = prior;
    if (prior.gaps.length || state === 'withdrawn' || state === 'decided') continue;
    groups.push({topic_id,revision,scope,kind,state,decider,investigator,resume,review_on,checkpoint,
      ...(prior.waiting_for.length && {waiting_for:prior.waiting_for}),tasks});
  }
  return groups;
}

async function collectTopics(file, path, request, asOf, previous, locale) {
  requireValue(selectedSkill('traceability-visualization'), 'capability_missing: traceability-visualization');
  const { read } = inputReader();
  const { cursor,...query } = topicSelector(typeof request === 'string' ? read(request) : request ?? {});
  const scopes = [];
  const data = snapshot(file,asOf,[],read,scope => scopes.push(scope),locale);
  const {trace} = data;
  const gaps = new Set([...data.blocked,...trace.issues].map(i => 'trace_' + i.code));
  const locations = locationsFor(scopes,data.rows,gaps);
  const c4 = await architecture(scopes.flatMap(s => s.models),data,{direction:'upstream'},new Set());
  const { readTopics } = await import('./topics.mjs');
  const topics = readTopics(path,data,{scopes,previous,architecture:c4.entries});
  for (const code of [...topics.gaps,...c4.gaps]) gaps.add(code);
  const all = selectTopics(topics.entries,query,data,locations,gaps);
  const runtime = ['context-query.mjs','topics.mjs','schemas/topic.schema.json'].map(name =>
    hash(readFileSync(new URL(name,import.meta.url))));
  const fingerprint = hash(JSON.stringify([runtime,trace.fingerprint,asOf,query,c4.fingerprint,topics,
    scopes.map(s => [s.bindings,s.evidenceFiles]),[...gaps]]));
  const offset = cursor?.offset ?? 0;
  const page = n => hash(JSON.stringify([fingerprint,n]));
  requireValue(!cursor || (cursor.fingerprint === page(offset) && offset < all.length),
    'stale query: 入力が変わったため、先頭から再検索してください');
  const entries = all.slice(offset,offset + (query.limit ?? 12));
  const shared_waits = sharedWaits(all,topics.entries,entries);
  const end = offset + entries.length;
  const next = end < all.length ? { ...query,cursor:{offset:end,fingerprint:page(end)} } : undefined;
  const unknown = topics.gaps.length || data.blocked.length || trace.projects.some(p => p.state !== 'available');
  return {trace,result:{contract:'ask.topics@1.0.0',as_of:asOf,query,fingerprint,
    source_fingerprint:trace.source_fingerprint,topic_fingerprint:topics.topic_fingerprint,
    coverage:gaps.size ? 'partial' : 'scoped',gaps:[...gaps].sort(),problems:topics.problems,
    offset,total:unknown ? null : all.length,entries,...(shared_waits.length && {shared_waits}),next}};
}

export async function queryTopics(file,path,request,asOf = new Date().toISOString().slice(0,10),previous,locale) {
  const first = await collectTopics(file,path,request,asOf,previous,locale);
  const again = await collectTopics(file,path,request,asOf,previous);
  requireValue(first.result.fingerprint === again.result.fingerprint && first.result.offset === again.result.offset,
    'stale inputs: 入力を確認し、先頭から再検索してください');
  return first;
}
