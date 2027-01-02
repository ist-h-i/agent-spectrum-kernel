// Local project records only. The model owns meaning; this command enforces
// identity, revision order and the presence (not authority) of decision evidence.
import { linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { parseArgs, isDeepStrictEqual } from 'node:util';
import { selectedSkill } from './context-architecture.mjs';
import { modelEvidence, queryTopics } from './context-query.mjs';
import { keyOf, refOf, regularPath } from './decision-input.mjs';
import { projectRecords } from './development-graph.mjs';
import { readWorkConfig, readGraphHistory } from './graph-history.mjs';
import { fields, hash, list, name, reference, requireValue, safe } from './sources.mjs';
import { validateTopic } from './topics.mjs';
import { view } from './work-view.mjs';
import { reportLanguage } from './language.mjs';

const root = regularPath(process.cwd(),true);
const dir = join(root,'.ask');
const profile = join(dir,'models/profile.json');
const stores = ['history','issues','decisions'];
const store = event => !event.topic ? 'history' : event.human ? 'decisions' : 'issues';
function directory(path) {
  if (!exists(path)) mkdirSync(path,{mode:0o700});
  return regularPath(path,true);
}
const exists = path => !!lstatSync(path,{throwIfNoEntry:false});
const read = path => JSON.parse(readFileSync(regularPath(path),'utf8'));
const idOf = id => {
  requireValue(/^[a-z0-9][a-z0-9._-]*$/.test(name(id)), 'Invalid ID');
  return id;
};

// Publish complete JSON once, without replacing a concurrent writer's entry.
function create(path,data) {
  const tmp = join(dir,randomUUID()+'.tmp');
  writeFileSync(tmp,JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600});
  try { linkSync(tmp,path); } finally { unlinkSync(tmp); }
}

function init(project) {
  idOf(project);
  requireValue(!exists(join(root,'ask-work')) && !exists(join(root,'ask-model.json')),
    'Migrate existing project records before initialization (see work.md)');
  const prior = readWorkConfig(root);
  if (prior) {
    requireValue(prior.project === project,'Project already configured with another ID');
    regularPath(profile);
    return {status:'unchanged',project};
  }
  directory(dir);
  for (const sub of stores.concat('metrics')) {
    const path = join(dir,sub);
    requireValue(!exists(path) || !readdirSync(regularPath(path,true)).length,'Review existing project records first');
  }
  const ignore = join(dir,'.gitignore');
  const policy = '/local/\n/cache/\n*.tmp\n';
  if (exists(ignore)) requireValue(readFileSync(regularPath(ignore),'utf8').endsWith(policy),'Review .ask/.gitignore');
  else writeFileSync(ignore,policy,{flag:'wx',mode:0o600});
  directory(join(dir,'models'));
  directory(join(dir,'config'));
  if (exists(profile)) regularPath(profile);
  else {
    create(join(dir,'models/records.json'),[]);
    create(profile,{projects:[{namespace:project,root:'../..',records:['.ask/models/records.json']}]});
  }
  create(join(dir,'config/project.json'),{version:1,project});
  return {status:'initialized',project};
}

function validate(event) {
  fields(event,['id','kind','at','feature','importance','people','models','tickets','topic_id',
    'topic','human','evidence_refs','project','recorded_at','summary']);
  idOf(event.id);
  for (const time of [event.at,event.recorded_at]) requireValue(new Date(time).toISOString() === time,'Expected UTC ISO timestamp');
  requireValue(event.at <= event.recorded_at,'Future activity');
  for (const key of ['feature','importance','summary']) if (event[key] !== undefined) name(event[key]);
  for (const person of list(event.people)) {
    fields(person,['name','role']);
    name(person.name);
    name(person.role);
  }
  for (const ref of list(event.models)) {
    reference(ref);
    requireValue(ref.kind && ref.observed_revision,'Versioned model reference required');
  }
  list(event.tickets).forEach(name);
  requireValue(list(event.evidence_refs).length,'Evidence required');
  event.evidence_refs.forEach(name);
  if (!event.topic) {
    requireValue(!event.id.startsWith('topic-'),'Activity IDs cannot use the reserved topic- prefix');
    requireValue(['implementation','design','review','verification','investigation','change'].includes(event.kind)
      && !Object.hasOwn(event,'human') && !Object.hasOwn(event,'topic'),'Invalid work kind');
    if (event.topic_id !== undefined) idOf(event.topic_id);
    return;
  }
  const {topic:t,human} = event;
  requireValue(event.kind === 'topic' && event.id === topicKey(t) && t.at === event.at.slice(0,10)
    && !Object.hasOwn(t,'history') && !Object.hasOwn(event,'topic_id'),'Invalid topic revision');
  const basis = list(t.refs).filter(r=>!r.model);
  const targets = new Map(basis.map(r=>[keyOf(r),r.observed_revision]));
  requireValue(targets.size === basis.length,'Conflicting versions of the same topic target');
  if (t.reflection === 'recorded') {
    // A request may precede its first model. Only an explicit first
    // edition can start that link. Never relax an existing target.
    const initial = !targets.size;
    requireValue(list(event.models).length || t.refs?.some(r=>r.model),'A recorded reflection needs a model link');
    const seen = new Set();
    for (const ref of list(event.models)) {
      const key = keyOf(ref);
      requireValue(!seen.has(key) && (initial ? ref.observed_revision === 1 : ref.observed_revision >= targets.get(key)),
        'Reflection must reference the original target or its first definition');
      seen.add(key);
      targets.delete(key);
    }
    requireValue(!targets.size && event.evidence_refs.some(r=>!t.evidence_refs?.includes(r)),
      'Record the applied sources and separate evidence');
  } else {
    requireValue(isDeepStrictEqual(event.models,t.refs?.filter(r=>!r.model)),'Mismatched topic references');
  }
  if (t.kind === 'investigation') {
    requireValue(!Object.hasOwn(event,'human') && !Object.hasOwn(t,'decider'),'Keep factual checks separate from choices');
    if (t.state === 'decided') requireValue(t.investigator && t.reflection === 'not_needed',
      'Record the investigator and evidence without adopting a choice');
    return;
  }
  const choices = {decided:['adopt','decline','accept-risk'],deferred:['defer'],withdrawn:['withdraw']};
  if (Object.hasOwn(choices,t.state)) {
    fields(human,['by','outcome','ref']);
    requireValue(name(human.by) === t.decider && choices[t.state].includes(human.outcome)
      && t.evidence_refs?.includes(name(human.ref)), 'Explicit owner decision required');
    if (t.state === 'decided') {
      requireValue(t.reflection,'Record reflection separately');
      // The portable topic schema intentionally has no human.outcome.
      // Non-adoption must remain non-actionable even after export.
      if (human.outcome !== 'adopt') requireValue(t.reflection === 'not_needed','Only an adoption can require a source edit');
    }
  } else requireValue(!Object.hasOwn(event,'human'),'Unexpected decision');
}

const topicKey = t => 'topic-'+idOf(t.topic_id)+'-'+t.revision;

// Keep the decision basis intact. Only navigation follows the resulting
// revision after reflection. An exported decision still cites the original.
function decisionBasis({at,revision,reflection,...basis}) { return basis; }

function replay(events) {
  const entries = new Map();
  for (const event of events.filter(e=>e.topic).sort((a,b)=>a.topic.revision-b.topic.revision)) {
    const {topic:t,human} = event;
    const prior = entries.get(t.topic_id);
    const history = [];
    if (prior) {
      const {revision,state,at,reason,evidence_refs} = prior.topic;
      requireValue(t.kind === prior.topic.kind,'A different kind of question needs a separate topic');
      requireValue(prior.event.at < event.at,'Out of order topic');
      history.push(...prior.topic.history,{revision,state,at,reason,...(evidence_refs && {evidence_refs})});
      if (state === 'decided' && t.state === state) {
        requireValue(isDeepStrictEqual(human,prior.event.human)
          && isDeepStrictEqual(decisionBasis(t),decisionBasis(prior.event.topic))
          && prior.topic.reflection === 'pending' && t.reflection === 'recorded',
          'Reopen before changing a decision');
      }
    }
    const topic = validateTopic({...t,history});
    entries.set(t.topic_id,{topic,location:event.id+'.json',event});
  }
  for (const event of events) if (event.topic_id) requireValue(entries.has(event.topic_id),'Unknown topic');
  return entries;
}

function load(project) {
  const events = stores.flatMap(sub=>{
    const path = join(dir,sub);
    if (!exists(path)) return [];
    return readdirSync(regularPath(path,true)).sort().map(file=>{
      const event = read(join(path,file));
      validate(event);
      requireValue(event.project === project && file === event.id+'.json' && sub === store(event),
        'Wrong project, record type or event ID');
      return event;
    });
  });
  return {events,entries:replay(events)};
}

function append(project,input) {
  const {events} = load(project);
  const now = new Date().toISOString();
  requireValue(!Object.hasOwn(input,'project') && !Object.hasOwn(input,'recorded_at'),'Project and recording time are automatic');
  const event = {...input,project,recorded_at:now,at:input.at ?? now};
  if (event.topic) {
    const t = event.topic;
    requireValue(!Object.hasOwn(input,'id') && !Object.hasOwn(input,'kind'),'Topic IDs and kind are automatic');
    event.kind = 'topic';
    event.id = topicKey(t);
    t.evidence_refs ??= event.human ? [event.human.ref] : event.evidence_refs;
    requireValue(!input.tickets && (t.reflection === 'recorded' || !input.models),'Set refs and tickets on the topic');
    event.models ??= t.refs?.filter(r=>!r.model);
    event.tickets = t.tickets;
  }
  const previous = events.find(e=>e.id === event.id);
  if (previous) {
    event.recorded_at = previous.recorded_at;
    if (input.at === undefined) event.at = previous.at;
  }
  if (event.topic) event.topic.at ??= event.at.slice(0,10);
  const stored = JSON.parse(JSON.stringify(event));
  validate(stored);
  if (previous) {
    requireValue(isDeepStrictEqual(previous,stored),'Conflicting revision or activity ID');
    return {status:'unchanged',id:event.id};
  }
  replay([...events,stored]);
  requireValue(readWorkConfig(root)?.project === project,'Configuration changed');
  create(join(directory(join(dir,store(stored))),safe(event.id+'.json')),stored);
  return {status:'recorded',id:event.id};
}

// The authored guide and tracker stay authoritative. Join only recorded work,
// never a title match or an old observation silently moved to a new revision.
function wikiIndex(project, options) {
  const guide = join(dir,'README.md');
  const wiki = exists(guide) ? '.ask/README.md' : null;
  if (wiki) regularPath(guide);
  const {data,scopes,locations,gaps} = projectRecords(profile,undefined,undefined,options.locale);
  const {rows,trace} = data;
  const {events,entries} = load(project);
  // A bounded report must not borrow tomorrow's answer. Replay before
  // applying any display filters, including the start of the date range.
  const through = e=>!options.to || e.at.slice(0,10)<=options.to;
  const latest = options.to ? replay(events.filter(e=>e.topic && through(e))) : entries;
  const backlinks = new Map();
  const included = e=>(!options.person || e.people?.some(p=>p.name===options.person))
    && through(e) && (!options.from || e.at.slice(0,10)>=options.from);
  const work = events.filter(e=>e.topic ? !options.person && latest.get(e.topic.topic_id)?.event===e : included(e)).map(e=>{
    const {id,at,kind,feature,tickets,topic,topic_id} = e;
    const models = list(e.models).map(ref=>{
      const row = rows.get(keyOf(ref));
      const match = !row?.revision ? 'unknown' :
        row.revision === ref.observed_revision ? 'same_revision' : 'different_revision';
      if (match === 'same_revision') {
        if (!backlinks.has(row.key)) backlinks.set(row.key,new Set());
        backlinks.get(row.key).add(id);
      }
      return {ref,match};
    });
    return {id,at,kind,feature,tickets,topic_id,topic,outcome:e.human?.outcome,models,path:'.ask/'+store(e)+'/'+id+'.json'};
  });
  const models = [...rows.values()].map(row=>({
    ...modelEvidence(row,locations.get(row.key) ?? []),title:row.title,note:row.note,gaps:row.gaps,
    links:row.links.filter(l=>l.key).map(l=>({via:l.relation,observed_revision:l.observed_revision,to:refOf(rows.get(l.key))})),
    work_ids:[...backlinks.get(row.key) ?? []]
  }));
  const index = {project,wiki,as_of:trace.as_of,topic_base:undefined,gaps:[...gaps].sort(),models,work};
  if (options.format==='json') {
    // Small enough to inspect before opening all model and activity rows.
    // These are candidates. The scoped resume query checks prerequisites.
    const active=[];
    for (const {topic:t} of entries.values()) {
      if (t.state==='withdrawn' || (t.state==='decided' && t.reflection!=='pending')) continue;
      const {topic_id,revision,kind,question,state,reflection,resume,checkpoint,review_on} = t;
      active.push({topic_id,revision,kind,question,state,reflection,resume,checkpoint,review_on});
    }
    index.topic_base={total:entries.size,active};
  }
  const {compare,period,from,to,emphasis,person,role,feature,importance,metric,split,names:named=false} = options;
  const dated = period !== undefined || from !== undefined || to !== undefined;
  const mode = options.mode ?? (compare ? 'compare' : options.scenario || emphasis==='topics' ? 'map' : person || role || split ? 'people' : dated || metric ? 'trend' : 'map');
  requireValue(split===undefined || ['area','feature','role','importance','time'].includes(split),'Invalid breakdown');
  requireValue(['map','trend','people','compare'].includes(mode),'Expected map, trend, people or compare');
  requireValue(metric === undefined || ['events','topics','waiting','models','refs','issues','prs'].includes(metric),'Invalid report metric');
  requireValue(period === undefined || ['month','day','hour'].includes(period),'Invalid report period');
  requireValue(!options.scenario || (options.focus && !options['hide-implementation'] && !compare && mode==='map'),
    'A scenario needs a focused model with visible implementation');
  requireValue(!compare || (mode==='compare' && (!metric || ['models','refs'].includes(metric))),'A saved comparison needs a structural metric');
  requireValue(!emphasis || ['checks','versions','warnings','topics'].includes(emphasis),'Expected checks, versions, warnings or topics');
  if (options.format==='html') {
    const {ui} = options.locale;
    const graphs = readGraphHistory(root,project);
    const result = JSON.parse(view({project,events,graphs},{from,to}));
    // The current map counts trace records. A saved graph can also hold
    // C4 context, which has its own identities and cannot be compared to them.
    const architecture = scopes.some(s=>s.models.length>0) || result.graphs.some(g=>g.models.some(r=>r.model));
    const snapshots = result.graphs.map(g=>{
      const models = g.models.filter(r=>!r.model).map(r=>reference(r));
      const ids = new Map(models.map((r,i)=>[keyOf(r),i]));
      const refs = g.dependencies.filter(d=>!d.from.model&&!d.to.model).map(({from,to,via,status})=>{
        const a = ids.get(keyOf(from)), b = ids.get(keyOf(to));
        requireValue(a!=null && b!=null && ['upstream','constraint','supersedes','related','context'].includes(via)
          && ['current','stale','unknown'].includes(status),'Invalid saved dependency');
        return {a,b,via,status};
      });
      return {at:g.recorded_at,partial:g.gaps.length>0,models,refs,
        path:'.ask/metrics/'+Date.parse(g.recorded_at)+'-'+g.source_digest+'.json'};
    });
    if (compare !== undefined) {
      const matches = snapshots.filter((s,i)=>result.graphs[i].source_digest===compare || s.at===compare);
      requireValue(matches.length===1,'Select a unique saved source_digest or recorded_at from view');
      const [{at,partial,models,path}] = matches;
      options.before = {at,partial,models,path};
    }
    function priorTopic(e) {
      if (!e.topic || latest.get(e.topic.topic_id).event.id===e.id) return;
      if (e.human?.outcome==='decline') return ui('当時の判断は見送り');
      if (e.topic.state==='withdrawn') return ui('取り下げ済み');
      if (e.topic.reflection==='pending') return ui('当時は反映待ち');
      return ui('過去の論点');
    }
    // Resolve the requested name before the date window hides a former
    // feature. Do not include other out-of-window names or observations.
    const normalize = s=>s.normalize('NFKC').trim().toLowerCase();
    const target = options.focus && normalize(options.focus);
    const focusFeatures = target ? [...new Set(events.filter(included).map(e=>e.feature).filter(n=>n && normalize(n)===target))] : [];
    // Assign aliases only inside this export, after the time and person restrictions.
    const aliases = new Map();
    const alias = value=>{
      if (!value) return;
      if (!aliases.has(value)) aliases.set(value,named ? value : ui('参加者 {0}',aliases.size+1));
      return aliases.get(value);
    };
    // Project only the shared explanation. Raw evidence, origin and private
    // actor fields belong to the source record. A person slice is incomplete.
    const names = named ? [] : [...new Set(events.flatMap(e=>[...list(e.people).map(p=>p.name),
      e.topic?.decider,e.topic?.investigator]).filter(Boolean))].sort((a,b)=>b.length-a.length);
    const text = s=>s && names.reduce((v,n)=>v.replaceAll(n,()=>ui('（匿名）')),s);
    function detail(e,carry) {
      if (!e.topic || person) return;
      const t=e.topic;
      const {topic_id,kind,state,revision,reflection} = t;
      const item={topic_id,kind,state,revision,reflection,outcome:e.human?.outcome};
      if (carry) return item;
      for (const key of ['question','reason','scope','comparison','recommendation','tradeoff','checkpoint']) item[key]=text(t[key]);
      for (const key of ['blocks','can_continue','affected','counterevidence']) item[key]=t[key]?.map(text);
      return {...item,actor:alias(kind==='investigation'?t.investigator:t.decider),
        resume:t.resume && {operation:t.resume.operation,layer:text(t.resume.layer),path:text(t.resume.path)},
        review_on:t.review_on,related:t.related,depends_on:t.depends_on,
        basis:reflection==='recorded'?t.refs?.filter(r=>!r.model):undefined};
    }
    const projectRow = (e,carry=false)=>{
      const t = detail(e,carry);
      return {at:e.at,kind:e.kind,path:'.ask/'+store(e)+'/'+e.id+'.json',
        feature:e.feature,importance:e.importance,topic:t,topic_id:person ? undefined : t?.topic_id ?? e.topic_id,
        summary:carry || person ? undefined : text(e.summary),
        models:list(e.models),tickets:e.tickets,stopped:priorTopic(e)};
    };
    const opening=new Map();
    if (from && !person) for (const e of events) {
      if (e.topic && e.at.slice(0,10)<from && !(opening.get(e.topic.topic_id)?.at>=e.at)) opening.set(e.topic.topic_id,e);
    }
    const rows = result.events.filter(included).map(e=>{
      const people = [];
      for (const p of e.people) {
        if (person !== undefined && person!==p.name) continue;
        const name = alias(p.name);
        if (!people.some(entry=>entry.name===name && entry.role===p.role)) people.push({name,role:p.role});
      }
      return {...projectRow(e),people};
    });
    requireValue(person===undefined || aliases.has(person),'Participant not recorded in this range');
    requireValue(role===undefined || rows.some(e=>e.people.some(p=>p.role===role)),'Role not recorded in this range');
    const candidates=[...rows,...opening.values()];
    requireValue(importance===undefined || candidates.some(e=>e.importance===importance),'Importance not recorded in this range');
    requireValue(feature===undefined || candidates.some(e=>e.feature===feature),'Feature not recorded in this range');
    options.timeline = {period,from,to,events:rows,opening:[...opening.values()].map(e=>projectRow(e,true)),focusFeatures,snapshots,architecture,mode,metric,split,role,feature,importance,person:aliases.get(person),named};
  }
  if (options.guide) options.guide = readFileSync(0,'utf8');
  return import('./wiki-map.mjs').then(({wikiMap}) =>
    wikiMap(index, data, wiki ? readFileSync(guide,'utf8') : '', options, scopes));
}

async function main([action,...args]) {
  requireValue(selectedSkill('traceability-visualization'),'capability_missing: traceability-visualization');
  if (action === 'init' && args.length === 1) return init(args[0]);
  const project = readWorkConfig(root)?.project;
  requireValue(project,'Project has not enabled work history');
  if (action === 'record' && !args.length) return append(project,JSON.parse(readFileSync(0,'utf8')));
  if (action === 'topics' && !args.length) return [...load(project).entries.values()].map(e=>e.topic);
  if (action === 'wiki') {
    const {values} = parseArgs({args,options:{format:{type:'string',default:'json'},focus:{type:'string'},
      related:{type:'boolean'},source:{type:'string'},guide:{type:'boolean'},emphasis:{type:'string'},
      'hide-implementation':{type:'boolean'},period:{type:'string'},from:{type:'string'},to:{type:'string'},
      mode:{type:'string'},metric:{type:'string'},split:{type:'string'},feature:{type:'string'},
      role:{type:'string'},importance:{type:'string'},
      person:{type:'string'},names:{type:'boolean'},
      lang:{type:'string'},labels:{type:'string'},compare:{type:'string'},scenario:{type:'string'}}});
    requireValue(values.format === 'html' || (values.format === 'json' && Object.keys(values).length===1),
      'Expected wiki [--format html [--lang tag] [--labels file] [--focus selector] [--related] [--source owner/repo@commit] [see product-evidence.md]]');
    return wikiIndex(project,{...values,locale:reportLanguage(values)});
  }
  if (action === 'resume' && args.length === 1) {
    const open = () => {
      const {entries} = load(project);
      for (const row of entries.values()) {
        const {topic,event} = row;
        if (topic.reflection === 'recorded' && event.models?.length) {
          row.topic = {...topic,refs:[...list(topic.refs).filter(r=>r.model),...event.models]};
        }
      }
      return {entries,problems:[],fingerprint:hash(JSON.stringify([...entries.values()]))};
    };
    const query = JSON.parse(args[0]);
    requireValue(query && typeof query === 'object','Expected topic selector');
    return (await queryTopics(profile,open,query)).result;
  }
  if (action === 'view') {
    const flags = ['format','lang','labels','from','to','period','person','importance','feature'];
    const {values} = parseArgs({args,options:Object.fromEntries(flags.map(k=>[k,{type:'string'}]))});
    return view({project,events:load(project).events,graphs:readGraphHistory(root,project)},{...values,locale:reportLanguage(values)});
  }
  throw new Error('Expected init <project> | record < input.json | wiki | topics | resume <query-json> | view [--format html|json]');
}

try {
  const result = await main(process.argv.slice(2));
  console.log(typeof result === 'string' ? result : JSON.stringify(result));
} catch (error) {
  console.error('ASK work:',error instanceof SyntaxError ? 'Invalid JSON' : error.message);
  process.exitCode = 1;
}
