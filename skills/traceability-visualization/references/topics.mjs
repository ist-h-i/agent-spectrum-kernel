// Progress is independent of the trace and verification inputs. Locators are
// data, never extra files to read or commands to run.
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { exact, keyOf, regularPath } from './decision-input.mjs';
import { core, hash, reference, requireValue, safe, validateId } from './sources.mjs';

const { validateSchemaValue } = await import(pathToFileURL(resolve(core,'scripts/json-schema-validation.mjs')));
const schema = JSON.parse(readFileSync(new URL('./schemas/topic.schema.json',import.meta.url)));
const topicId = new RegExp(schema.$defs.id.pattern,'u');
const terminal = state => ['decided','withdrawn'].includes(state);
const event = ({revision,state,at,reason,evidence_refs}) => ({revision,state,at,reason,evidence_refs});

export function validateTopic(topic) {
  const errors = validateSchemaValue(topic,schema);
  requireValue(!errors.length, 'topic ' + errors.slice(0,3).join(' / '));
  if (topic.resume?.path) {
    safe(topic.resume.path);
    requireValue(topic.resume.namespace,'変更箇所にはプロジェクト名も必要です');
  }
  for (const ref of topic.refs ?? []) {
    if (ref.model) {
      safe(ref.model);
      validateId(ref.artifact_id,ref.kind);
    } else reference(ref);
  }
  let last;
  for (const step of [...topic.history ?? [],topic]) {
    requireValue(step.revision === (last?.revision ?? 0) + 1 && (!last || last.at <= step.at), 'topic_revision');
    if (last?.state !== step.state) {
      requireValue(terminal(last?.state) === (step.state === 'reopened'), 'topic_reopen');
    } else if (step.state === 'decided') {
      requireValue(isDeepStrictEqual(new Set(last.evidence_refs),new Set(step.evidence_refs)), 'topic_reopen');
    }
    last = step;
  }
  return topic;
}

// A folder holds one source per ID. An exported ticket collection can
// instead provide the same records in one array. Don't pick a winner.
function load(path, protectedPaths) {
  const entries = new Map(), seen = new Map(), problems = [], receipts = [];
  const issue = (code,source,topic_id) => problems.push({code,source,topic_id});
  function visit(file) {
    let source;
    try {
      source = safe(basename(file));
      if (!source.endsWith('.json') || protectedPaths.has(resolve(file))) return issue('forbidden',source);
      const bytes = readFileSync(regularPath(file));
      receipts.push([source,hash(bytes)]);
      const value = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
      const items = Array.isArray(value) ? value : [value];
      for (const [index,topic] of items.entries()) {
        const location = source + (Array.isArray(value) ? '#/' + index : '');
        const id = topic?.topic_id;
        if (typeof id === 'string' && topicId.test(id)) {
          if (seen.has(id)) {
            entries.delete(id);
            issue('conflict',seen.get(id) + ' / ' + location,id);
            continue;
          }
          seen.set(id,location);
        }
        try {
          validateTopic(topic);
          entries.set(id,{topic,location});
        } catch (error) {
          issue(error.message === 'topic_revision' ? 'revision' : 'invalid',location,seen.has(id) ? id : undefined);
        }
      }
    } catch (error) {
      issue(error instanceof SyntaxError || error.code === 'ERR_ENCODING_INVALID_ENCODED_DATA' ? 'invalid'
        : error.code && !['EACCES','EPERM'].includes(error.code) ? 'unavailable' : 'forbidden',source);
    }
  }
  try {
    if (!lstatSync(path).isDirectory()) visit(path);
    else {
      for (const file of readdirSync(regularPath(path,true)).sort()) visit(join(path,file));
    }
  } catch (error) {
    issue(!error.code || ['EACCES','EPERM'].includes(error.code) ? 'forbidden' : 'unavailable');
  }
  return { entries,problems,fingerprint:hash(JSON.stringify([receipts,problems])) };
}

function comparePrevious(current, previous) {
  for (const problem of previous.problems) {
    current.problems.push({ ...problem,code:'baseline' });
    if (problem.topic_id) current.entries.delete(problem.topic_id);
  }
  for (const [topic_id,{topic:prior,location}] of previous.entries) {
    const candidate = current.entries.get(topic_id);
    const topic = candidate?.topic;
    if (topic && (topic.revision === prior.revision ? isDeepStrictEqual(topic,prior)
      : topic.revision > prior.revision && isDeepStrictEqual(topic.history.slice(0,prior.revision).map(event),
        [...prior.history ?? [],prior].map(event)))) continue;
    current.entries.delete(topic_id);
    const code = !topic ? 'missing' : topic.revision < prior.revision ? 'rollback' : 'conflict';
    current.problems.push({ code,topic_id,source:candidate?.location ?? location });
  }
}

function cyclic(id, entries) {
  const queue = [...entries.get(id).topic.depends_on ?? []], visited = new Set();
  while (queue.length) {
    const next = queue.pop();
    if (next === id) return true;
    if (visited.has(next)) continue;
    visited.add(next);
    queue.push(...entries.get(next)?.topic.depends_on ?? []);
  }
  return false;
}

// Only an exact model-qualified C4 node or a resolved, versioned trace
// record may supply a navigation target. Neither is approval evidence.
function resolveLink(ref, snapshot, architecture) {
  const project = snapshot.trace.projects.find(p => p.namespace === ref.namespace);
  if (!project) return {ref,gap:'forbidden'};
  if (!snapshot.roots.has(ref.namespace) || project.state !== 'available') return {ref,gap:'unavailable'};
  if (ref.model) {
    const hit = architecture?.find(e => isDeepStrictEqual(e.ref,ref));
    if (!hit) return {ref,gap:architecture ? 'broken_ref' : 'c4_unavailable'};
    if (hit.classification === 'unknown') return {ref,gap:'c4_unconfirmed'};
    return {ref,source:hit.source,locations:hit.locations};
  }
  try {
    const row = exact(snapshot.rows,ref);
    if (row.external_index) return {ref,gap:'unconfirmed_index'};
    return {ref,key:row.key,source:row.source};
  } catch {
    return {ref,gap:snapshot.rows.has(keyOf(ref)) ? 'stale_ref' : 'broken_ref'};
  }
}

export function readTopics(path, snapshot, {previous,scopes = [],architecture} = {}) {
  const protectedPaths = new Set();
  for (const {project,sources,evidenceFiles} of scopes) {
    const root = snapshot.roots.get(project.namespace);
    if (root) for (const file of [...sources.map(([,file]) => file),...evidenceFiles.map(e => e.path)]) {
      protectedPaths.add(resolve(root,file));
    }
  }
  // A work history supplies validated current revisions in memory. Reopen
  // it on each consistency pass just like a ticket export.
  const current = typeof path === 'function' ? path() : load(path,protectedPaths);
  const baseline = previous === undefined ? undefined : load(previous,protectedPaths);
  if (baseline) comparePrevious(current,baseline);
  const {problems} = current;
  const entries = [];
  for (const id of [...current.entries.keys()].sort()) {
    const {topic,location,event} = current.entries.get(id);
    const links = (topic.refs ?? []).map(ref => resolveLink(ref,snapshot,architecture));
    const gaps = new Set(links.map(l => l.gap).filter(Boolean));
    const flags = [];
    if (topic.at > snapshot.trace.as_of) {
      problems.push({code:'future',topic_id:id,source:location});
      continue;
    }
    if (topic.resume?.namespace && !snapshot.roots.has(topic.resume.namespace)) gaps.add('forbidden');
    if (cyclic(id,current.entries)) gaps.add('cycle');
    const missing = target => !current.entries.has(target) || current.entries.get(target).topic.at > snapshot.trace.as_of;
    if (topic.depends_on?.some(missing)) gaps.add('missing_topic');
    if (['related','split_from','merged_from','replaces'].some(key => topic[key]?.some(missing))) flags.push('missing_related');
    if (!links.length) flags.push('unlinked');
    if (topic.state !== 'withdrawn' && (!(topic.kind === 'investigation' ? topic.investigator : topic.decider) ||
      (topic.state === 'investigating' && !topic.investigator))) {
      flags.push('unassigned');
    }
    if (!terminal(topic.state)) {
      if (topic.review_on && topic.review_on <= snapshot.trace.as_of) flags.push('due');
      if (topic.checkpoint) flags.push('checkpoint');
    }
    entries.push({...topic,source:location,links,gaps:[...gaps],flags,
      ...(event?.human && {human:event.human,decision_refs:event.topic.refs ?? []})});
  }
  const waitingFor = prerequisites(entries,e => !e.gaps.length);
  for (const entry of entries) entry.waiting_for = waitingFor(entry);
  const gaps = [...new Set([...problems.map(p => p.code),...entries.flatMap(e => e.gaps)])].sort();
  return {topic_fingerprint:current.fingerprint,baseline_fingerprint:baseline?.fingerprint,entries,gaps,problems};
}

// Queries can locate work from a progress record. A write proposal must
// independently establish each prerequisite from the owner's evidence.
export function prerequisites(entries, supported) {
  const index = new Map(entries.map(e => [e.topic_id,e])), ready = new Map();
  function settled(id) {
    if (ready.has(id)) return ready.get(id);
    const e = index.get(id);
    ready.set(id,false);
    const complete = e?.state === 'decided' && supported(e) && !e.flags.includes('unassigned')
      && (e.depends_on ?? []).every(settled);
    ready.set(id,complete);
    return complete;
  }
  return entry => (entry.depends_on ?? []).filter(id => !settled(id));
}
