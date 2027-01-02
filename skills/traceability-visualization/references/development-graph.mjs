// A replaceable projection of local sources. Queries always reopen the sources.
import { linkSync, lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, posix } from 'node:path';
import { architecture, inspector, selectedSkill } from './context-architecture.mjs';
import { locationsFor } from './context-query.mjs';
import { graph } from './decision-graph.mjs';
import { appendGraphHistory, workConfigSnapshot } from './graph-history.mjs';
import { refOf, regularPath, snapshot } from './decision-input.mjs';
import { hash, list, requireValue, safe } from './sources.mjs';

const contract = 'ask.development-graph@1.0.0';
const cacheDir = '.ask/cache';
const stateDir = '.agent-spectrum-kernel';
const encode = doc => JSON.stringify(doc, null, 2) + '\n';

// The profile lives two levels under the workspace. Only this fixed prefix
// may walk up, and the remaining subproject path must stay inside it.
function workspaceRoot(root) {
  if (root === '../..') return '.';
  requireValue(typeof root === 'string' && root.startsWith('../../'),'Expected a workspace-relative project');
  return safe(root.slice(6));
}

function local(path,base) {
  const full = posix.join(workspaceRoot(base),safe(path));
  requireValue(!full.split('/').some(p => p.toLowerCase() === stateDir)
    && !/^\.ask(?:$|\/(?!models(?:\/|$)))/iu.test(full), 'Model output cannot be an input');
}

// Automatic work is confined to one workspace. Interactive queries can still
// select a separate, trusted profile that spans external repositories.
function readScope(file, work) {
  const bytes = readFileSync(regularPath(file));
  const profile = JSON.parse(bytes.toString('utf8'));
  for (const p of list(profile.projects)) {
    workspaceRoot(p.root);
    for (const role of ['adrs','records','indexes','models','tests','inputs','evidence'])
      for (const path of list(p[role])) local(path,p.root);
  }
  return {profile,digest:hash(bytes),work};
}

// Use the same workspace boundary and resolved bindings for the Wiki and graph.
export function projectRecords(file, scope = readScope(file), day = new Date().toISOString().slice(0,10), locale) {
  const scopes = [];
  const data = snapshot(file,day,[],() => structuredClone(scope.profile),s => scopes.push(s),locale);
  const {rows,trace} = data;
  const gaps = new Set([...trace.issues,...data.blocked].map(issue => issue.code));
  const locations = locationsFor(scopes,rows,gaps);
  return {data,scopes,gaps,locations};
}

async function project(file, scope, day, inspect) {
  const {data,scopes,gaps,locations} = projectRecords(file,scope,day);
  const {rows,trace} = data;
  const {state} = graph(data);
  const nodes = [], edges = [];
  const evidence = scopes.flatMap(s => s.evidenceFiles);
  const inputs = new Map();
  const fileKey = (namespace,path) => JSON.stringify([namespace,path]);
  for (const {project,sources} of scopes) {
    for (const [role,path,sha256] of sources) {
      if (role !== 'inputs' && role !== 'tests') continue;
      const ref = {namespace:project.namespace,kind:role === 'inputs' ? 'input' : 'test',path};
      nodes.push({ref,sha256});
      if (role === 'inputs') inputs.set(fileKey(ref.namespace,path),ref);
    }
  }
  const mapped = new Set();
  for (const row of rows.values()) {
    const ref = refOf(row);
    const status = state(row);
    if (status === 'unknown') gaps.add('unconfirmed');
    if (row.gaps.length) gaps.add('record_gap');
    const source = row.external_index ? {path:row.external_index} : row.source;
    nodes.push({ref,source,state:status});
    for (const link of row.links) {
      const target = rows.get(link.key);
      if (!target) continue;
      const version = link.observed_revision;
      edges.push({from:ref,to:refOf(target),via:link.relation,observed_revision:version,
        status:!version || !target.revision ? 'unknown' : version === target.revision ? 'current' : 'stale'});
    }
    const implementations = new Set();
    for (const {namespace,path} of locations.get(row.key) ?? []) {
      const from = inputs.get(fileKey(namespace,path));
      if (implementations.has(from)) continue;
      implementations.add(from);
      mapped.add(from);
      edges.push({from,to:ref,via:'implements'});
    }
    if (!row.external_index) for (const check of row.checks) {
      const {namespace,path,line,observed_revision,status} = check;
      edges.push({from:{namespace,kind:'test',path},to:ref,via:'checks',line,observed_revision,status,
        evidence_path:check.evidence?.path});
    }
  }

  const models = scopes.flatMap(s => s.models);
  for (const {model,namespace} of models) for (const s of model.scopes) {
    const base = scope.profile.projects.find(p=>p.namespace===namespace).root;
    for (const path of s.include) local(path,base);
    for (const file of s.snapshot?.files ?? []) local(file.path,base);
  }
  const c4 = await architecture(models,data,{direction:'both'},new Set(),async () => inspect);
  for (const gap of c4.gaps) gaps.add(gap);
  const ids = new Map();
  const modelKey = (namespace,path,id) => JSON.stringify([namespace,path,id]);
  for (const {ref,source,classification,locations,spec_refs} of c4.entries) {
    nodes.push({ref,source,state:classification});
    ids.set(modelKey(ref.namespace,ref.model,ref.artifact_id),ref);
    if (classification === 'unknown') continue;
    for (const spec of spec_refs ?? []) edges.push({from:ref,to:spec,via:'spec'});
    if (ref.kind !== 'claim') continue;
    for (const {path,line} of locations) {
      const from = inputs.get(fileKey(ref.namespace,path));
      if (from) {
        mapped.add(from);
        edges.push({from,to:ref,via:'source',line});
      }
    }
  }
  for (const {namespace,path,model} of models) {
    const id = key => ids.get(modelKey(namespace,path,key));
    for (const row of [...model.elements,...model.relationships]) {
      const from = id(row.id);
      if (!from) continue;
      for (const via of ['claim','parent','from','to']) {
        const to = id(row[via]);
        if (to) edges.push({from,to,via});
      }
    }
  }
  if (mapped.size < inputs.size) gaps.add('unmapped_input');
  if (!nodes.length) gaps.add('empty');
  const body = {contract,as_of:day,profile_sha256:scope.digest,source_fingerprint:trace.source_fingerprint,
    architecture_fingerprint:c4.fingerprint,coverage:gaps.size ? 'partial' : 'scoped',gaps:[...gaps].sort(),evidence,nodes,edges};
  return {...body,digest:hash(encode(body))};
}

function previous(root) {
  const dir = join(root,cacheDir);
  if (!lstatSync(dir,{throwIfNoEntry:false})) return;
  const path = join(regularPath(dir,true),'model-graph.json');
  if (!lstatSync(path,{throwIfNoEntry:false})) return;
  const bytes = readFileSync(regularPath(path),'utf8');
  const {digest,...body} = JSON.parse(bytes);
  requireValue(body.contract === contract && digest === hash(encode(body))
    && bytes === encode({...body,digest}), 'Preserving manually edited model graph');
  return bytes;
}

function publish(root,before,bytes,work,result) {
  const dir = join(root,cacheDir);
  if (!lstatSync(dir,{throwIfNoEntry:false})) mkdirSync(dir);
  const ignore = join(regularPath(dir,true),'.gitignore');
  // A profile can be installed independently of work init. Never publish
  // the cache into a tracked or visible path, even in a nested project.
  for (let parent = root; ; parent = dirname(parent)) {
    if (lstatSync(join(parent,'.git'),{throwIfNoEntry:false})) {
      const ignored = () => spawnSync('git',['check-ignore','-q','--',cacheDir+'/model-graph.json'],{cwd:root}).status === 0;
      if (!ignored()) {
        if (!lstatSync(ignore,{throwIfNoEntry:false})) writeFileSync(ignore,'*\n',{flag:'wx'});
        requireValue(ignored(),'Review Git tracking and ignore rules for .ask/cache/');
      }
      break;
    }
    if (parent === dirname(parent)) break;
  }
  const dest = join(regularPath(dir,true),'model-graph.json');
  const lock = dest + '.lock';
  writeFileSync(lock,bytes,{flag:'wx',mode:0o600});
  let moved = false;
  try {
    requireValue(previous(root) === before,'Concurrent model graph update');
    requireValue(workConfigSnapshot(root)?.digest === work?.digest,'Project history configuration changed');
    if (work) appendGraphHistory(root,work.config.project,result);
    if (before === bytes) return;
    if (before === undefined) linkSync(lock,dest);
    else { renameSync(lock,dest); moved = true; }
  } finally {
    if (!moved) unlinkSync(lock);
  }
}

// Setup writes projected files before committing the new install state.
// Check the actual files even if the state digest has not changed.
function checkProjection(root,state) {
  const digest = path => hash(readFileSync(regularPath(join(root,safe(path)))));
  for (const asset of state.projection_plan.projected_managed_assets) {
    if (asset.asset_kind === 'skills') requireValue(digest(asset.path) === state.managed_files[asset.path].sha256,
      'Installed skill changed during refresh');
  }
  for (const input of state.projection_plan.renderer_inputs.canonical) {
    if (input.role === 'runtime_source' || input.path === 'schemas/architecture-model.schema.json'
      || input.path === 'schemas/claim-evidence-status.schema.json') {
      requireValue('sha256:' + digest(input.path) === input.digest,'Installed runtime or schema changed during refresh');
    }
  }
}

// A separate entry prevents a partially installed helper from silently
// ignoring the managed snapshot as an extra argument to a manual refresh.
export function prepareManagedGraph(directory,expected) {
  requireValue(typeof expected === 'string' && /^[a-f0-9]{64}$/.test(expected),'Missing model snapshot');
  return prepareDevelopmentGraph(directory,expected);
}

// The managed runner pins the installation, profile and previous output
// before implementation. Bind the CLI's own reads to that same snapshot.
export async function prepareDevelopmentGraph(directory,expected) {
  const root = regularPath(directory,true);
  const installation = () => {
    if (expected === undefined) return;
    for (const state of ['install-state.json','codex-install-state.json']) {
      requireValue(!lstatSync(join(root,stateDir,state+'.in-progress.json'),{throwIfNoEntry:false}),'Installation in progress');
    }
    return readFileSync(regularPath(join(root,stateDir,'codex-install-state.json')));
  };
  const stateBytes = installation();
  const installed = stateBytes && hash(stateBytes);
  requireValue(selectedSkill('traceability-visualization',installed),'capability_missing: traceability-visualization');
  const file = join(root,'.ask/models/profile.json');
  const before = previous(root);
  let state, work, workError;
  try { work = workConfigSnapshot(root); }
  catch (error) { workError = error; } // --check-graph only checks the projection.
  const scope = readScope(file,work);
  if (expected !== undefined) {
    const pins = [installed,scope.digest,before === undefined ? null : hash(before)];
    if (work) pins.push(work.digest);
    const snapshot = hash(JSON.stringify(pins));
    requireValue(snapshot === expected,'Model snapshot changed during implementation');
    state = JSON.parse(stateBytes.toString('utf8'));
    checkProjection(root,state);
  }
  const inspect = scope.profile.projects.some(p => p.models?.length) ? await inspector(installed) : undefined;
  return async ({check=false}={}) => {
    if (!check && workError) throw workError;
    const stable = () => requireValue((!state || hash(installation()) === installed) && readScope(file).digest === scope.digest && previous(root) === before,
      'Model installation, profile or output changed during development');
    stable();
    const day = new Date().toISOString().slice(0,10);
    const result = await project(file,scope,day,inspect);
    const bytes = encode(result);
    requireValue(bytes === encode(await project(file,scope,day,inspect)),'Model inputs changed during refresh');
    if (state) checkProjection(root,state);
    stable();
    const changed = before !== bytes;
    requireValue(!check || !changed,'Missing or stale development graph');
    if (!check && (changed || work)) publish(root,before,bytes,work,result);
    else if (!check) requireValue(!workConfigSnapshot(root),'Project history configuration changed');
    return {status:check ? 'current' : changed ? 'updated' : 'unchanged',coverage:result.coverage,
      nodes:result.nodes.length,edges:result.edges.length,gaps:result.gaps};
  };
}
