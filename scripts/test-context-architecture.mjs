import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { bind } from '../skills/architecture-modeling/references/architecture-model.mjs';
import { architecture } from '../skills/traceability-visualization/references/context-architecture.mjs';
import { keyOf } from '../skills/traceability-visualization/references/decision-input.mjs';

const spec_ref = { artifact_id:'reservation__last-seat--specification', item_id:'no-overbooking', observed_revision:2 };
const ref = { ...spec_ref, namespace:'tickets', kind:'specification' };
function fixture(t, prepare) {
  const root = mkdtempSync(join(tmpdir(), 'ask-context-architecture-'));
  t.after(() => rmSync(root, { recursive:true, force:true }));
  const git = (...args) => execFileSync('git', ['-C', root, '-c', 'user.name=Example', '-c',
    'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...args], { stdio:'pipe' });
  git('init', '-q');
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/action'), 'updateCounter\n');
  writeFileSync(join(root, 'requirements'), 'Do not overbook.');
  writeFileSync(join(root, 'spec.json'), JSON.stringify({
    artifact_id:spec_ref.artifact_id, revision:2, items:[{ item_id:spec_ref.item_id, status:'accepted' }],
  }));
  git('add', '.');
  git('commit', '-qm', 'fixture');
  const draft = JSON.parse(readFileSync(new URL('../skills/architecture-modeling/references/last-seat.json', import.meta.url)));
  draft.claims[1].sources[0].anchor = 'updateCounter';
  prepare?.(draft);
  const model = bind(draft, root);
  const models = [{ namespace:'tickets', path:'model.json', model }];
  const snapshot = { roots:new Map([['tickets', root]]), rows:new Map([[keyOf(ref), { revision:2 }]]) };
  const query = (q, selected = []) => architecture(models, snapshot, { direction:'both', ...q }, new Set(selected));
  return { root, model, models, snapshot, query };
}

test('C4 uses exact anchors, distinguishes logical layers and walks ancestors without sibling expansion', async t => {
  const { query } = fixture(t);
  const input = { namespace:'tickets', path:'src/action', symbol:'updateCounter', kind:'component' };
  const result = await query(input);
  assert.deepEqual(await query(input), result);
  assert.deepEqual(result.entries.map(e => e.ref.kind).sort(), ['component','container','relationship','system']);
  assert.ok(result.entries.every(e => e.classification === 'background' && e.ref.namespace === 'tickets'));
  assert.ok(result.entries.every(e => !e.ref.artifact_id.includes('arbitration')));
  const system = result.entries.find(e => e.ref.kind === 'system');
  assert.deepEqual(system.path.map(p => p.via), ['parent','parent']);
  assert.deepEqual(system.spec_refs, [ref]);
  const filtered = await query({...input,relations:['parent']});
  assert.ok(filtered.gaps.includes('filtered_relation'));
  assert.ok(!filtered.entries.some(e => e.spec_refs));
  assert.ok(!JSON.stringify(result).includes('updateCounter'));
  assert.ok(!JSON.stringify(result).includes('Both may accept'));
  for (const wrong of [{ namespace:'booking' }, { subject:'local' }, { symbol:'update' }, { layer:'component' }])
    assert.deepEqual((await query({ ...input, ...wrong })).entries, []);
  const children = await query({ kind:'system', direction:'downstream', relations:['child'] });
  assert.deepEqual(children.entries.map(e => e.ref.kind).sort(), ['component','container','container','system']);
  assert.equal(children.entries.find(e => e.ref.artifact_id.includes('arbitration')).classification, 'unknown');
  const caller = await query({ kind:'component', direction:'downstream', relations:['relationship'] });
  assert.deepEqual(caller.entries.map(e => e.ref.kind).sort(), ['component','container','relationship']);
  assert.equal((await query({ kind:'component', direction:'upstream', relations:['relationship'] })).entries.length, 1);
});

test('only current explicit spec links cross models and stale C4 evidence changes the fingerprint', async t => {
  const { root, query, snapshot, model } = fixture(t);
  const direct = { namespace:'tickets', kind:'claim', spec_ref };
  const current = await query(direct);
  assert.deepEqual(current.entries.map(e => e.spec_refs), [[ref]]);
  assert.deepEqual((await query({ ...direct, spec_ref:{ ...spec_ref, observed_revision:1 } })).entries, []);
  const reverse = await query({ ref }, [keyOf(ref)]);
  assert.ok(reverse.entries.some(e => e.ref.kind === 'system' && e.reason === 'spec'));
  assert.deepEqual((await query({ ref }, [keyOf({ ...ref, namespace:'elsewhere' })])).entries, []);
  snapshot.rows.get(keyOf(ref)).revision++;
  assert.ok((await query(direct)).gaps.includes('c4_spec_unresolved'));
  assert.ok((await query(direct)).entries.every(e => !e.spec_refs?.length));
  snapshot.rows.get(keyOf(ref)).revision--;
  writeFileSync(join(root, 'spec.json'), '{}');
  const stale = await query(direct);
  assert.notEqual(stale.fingerprint, current.fingerprint);
  assert.ok(stale.entries.every(e => e.classification === 'unknown' && !e.spec_refs?.length));
  assert.ok(stale.gaps.includes('c4_stale'));
  model.claims[0].sources[0].path = '../outside';
  assert.deepEqual((await query(direct)).entries, []);
});

test('unselected C4 is unavailable even when its module remains in a projected adapter', async t => {
  const { root, models, snapshot } = fixture(t);
  const repo = resolve(import.meta.dirname, '..');
  const state = join(root, '.agent-spectrum-kernel');
  mkdirSync(state);
  for (const file of ['scripts/json-schema-validation.mjs','scripts/semantic-id.mjs','schemas/architecture-model.schema.json','schemas/claim-evidence-status.schema.json'])
    cpSync(join(repo, file), join(root, file));
  for (const [surface, adapter] of [['.agents','codex'],['.claude','claude']]) {
    const skill = 'skills/traceability-visualization/references';
    const path = join(root, surface, skill, 'context-architecture.mjs');
    cpSync(join(repo, skill), dirname(path), { recursive:true });
    const c4 = 'skills/architecture-modeling/references';
    cpSync(join(repo, c4), join(root, surface, c4), { recursive:true });
    const { architecture:projected } = await import(pathToFileURL(path));
    const { queryContext } = await import(pathToFileURL(join(dirname(path),'context-query.mjs')));
    const run = () => projected(models, snapshot, { kind:'system', direction:'upstream' }, new Set());
    const install = selected_skills => writeFileSync(join(state, adapter + '-install-state.json'),
      JSON.stringify({ install_status:'installed', selected_skills }));
    install(['traceability-visualization']);
    assert.ok((await run()).gaps.includes('c4_capability_missing'));
    install(['traceability-visualization','architecture-modeling']);
    assert.equal((await run()).entries[0]?.ref.kind, 'system');
    install(['traceability-visualization']);
    assert.deepEqual((await run()).entries, []);
    install(['architecture-modeling']);
    await assert.rejects(queryContext('never-read','never-read'),/capability_missing/);
  }
});

test('the CLI follows a current C4 parent to the exact spec and invalidates stale pages', t => {
  const { root, model } = fixture(t);
  const put = (file, data) => writeFileSync(join(root,file),JSON.stringify(data));
  put('model.json',model);
  put('project.json',{projects:[{namespace:'tickets',root:'.',models:['model.json'],records:['records.json']}]});
  const spec = { kind:'specification',artifact_id:ref.artifact_id,item_id:ref.item_id,revision:2,
    status:'accepted',enforcement:'required',applies_to:['tickets'] };
  put('records.json',[spec,{kind:'contract',artifact_id:'sibling__other--contract',revision:1,status:'active',
    upstream_refs:[ref]}]);
  const cli = resolve(import.meta.dirname,'../skills/traceability-visualization/references/traceability.mjs');
  const run = q => {
    put('request.json',q);
    return JSON.parse(execFileSync(process.execPath,[cli,'project.json','--context','request.json'],{cwd:root,stdio:'pipe'}));
  };
  const q = {operation:'implementation',namespace:'tickets',path:'src/action',kind:'component'};
  const results = run(q);
  const first = results.entries[0];
  assert.deepEqual(first.ref,ref);
  assert.equal(first.classification,'required');
  assert.equal(first.path[0].via,'spec');
  assert.equal(first.start.kind,'system');
  assert.ok(!results.entries.some(e => e.ref.kind === 'contract'));
  const page = run({...q,limit:1});
  assert.ok(page.next);
  writeFileSync(join(root,'src/action'),'changed\n');
  assert.throws(() => run(page.next),/stale/);
  const stale = run(q);
  assert.equal(stale.coverage,'partial');
  assert.ok(stale.gaps.includes('c4_stale'));
  assert.ok(!stale.entries.some(e => e.ref.kind === 'specification'));
  const changed = run({...q,limit:1});
  assert.ok(changed.next);
  writeFileSync(join(root,'src/action'),'changed again\n');
  assert.throws(() => run(changed.next),/stale/);
});

test('a current path still reaches the parent spec when an unconfirmed sibling is visited first', async t => {
  for (const first of [true,false]) {
    const {query} = fixture(t, draft => {
      const proposal = {...draft.elements[3], id:'reservation__proposed--component',claim:draft.claims[2].id};
      if (first) draft.elements.unshift(proposal);
      else draft.elements.push(proposal);
    });
    const r = await query({kind:'component',direction:'upstream'});
    const system = r.entries.find(e => e.ref.kind === 'system');
    assert.deepEqual(system.spec_refs,[ref]);
    assert.equal(system.path[0].from,'reservation__local-counter--component');
    assert.ok(r.gaps.includes('c4_unconfirmed'));
  }
});

test('an independent current C4 basis survives a weaker route to the same spec', async t => {
  const {root,model} = fixture(t);
  const {queryContext} = await import('../skills/traceability-visualization/references/context-query.mjs');
  const put = (file, value) => {
    const path = join(root,file);
    writeFileSync(path, JSON.stringify(value));
    return path;
  };
  put('model.json',model);
  const profile = put('profile.json',{projects:[{namespace:'tickets',root:'.',models:['model.json'],records:['records.json']}]});
  const request = put('request.json',{operation:'design',subject:'booking'});
  for (const other of [{context_refs:[ref]},{upstream_refs:[{...ref,observed_revision:1}]}]) {
    put('records.json',[
      { kind:'specification',artifact_id:ref.artifact_id,item_id:ref.item_id,revision:2,
        status:'accepted',enforcement:'required',applies_to:['tickets'] },
      { kind:'adr',artifact_id:'reservation__booking--adr',revision:1,status:'accepted',...other },
    ]);
    const r = await queryContext(profile,request);
    const item = r.entries.find(e => e.ref.kind === 'specification');
    assert.equal(item.classification,'required');
    assert.equal(item.start.kind,'system');
  }
});

test('a reverse context link cannot make itself mandatory via a C4 round trip', async t => {
  const {root,model} = fixture(t);
  const {queryContext} = await import('../skills/traceability-visualization/references/context-query.mjs');
  const put = (file, value) => {
    const path = join(root,file);
    writeFileSync(path, JSON.stringify(value));
    return path;
  };
  put('model.json',model);
  const profile = put('profile.json',{projects:[{namespace:'tickets',root:'.',models:['model.json'],records:['records.json']}]});
  const basis = { namespace:'tickets', kind:'adr', artifact_id:'reservation__booking--adr', observed_revision:2 };
  const request = put('request.json',{operation:'review',ref:basis});
  for (const [version,expected] of [[2,'background'],[1,'unknown']]) {
    put('records.json',[
      { kind:'specification',artifact_id:ref.artifact_id,item_id:ref.item_id,revision:2, status:'accepted',
        enforcement:'required',applies_to:['tickets'],context_refs:[{...basis,observed_revision:version}] },
      { kind:'adr',artifact_id:basis.artifact_id,revision:2,status:'accepted' },
    ]);
    const r = await queryContext(profile,request);
    const item = r.entries.find(e => e.ref.kind === 'specification');
    assert.equal(item.classification,expected);
    assert.deepEqual(item.start,basis);
  }
});

test('a recorded premise stays background through a consumer and its C4 model', async t => {
  const {root,model} = fixture(t);
  const {createHash} = await import('node:crypto');
  const {queryContext} = await import('../skills/traceability-visualization/references/context-query.mjs');
  const put = (file, value) => {
    const path = join(root,file);
    writeFileSync(path, JSON.stringify(value));
    return path;
  };
  put('model.json',model);
  const basis = {namespace:'tickets',kind:'adr',artifact_id:'reservation__booking--adr',observed_revision:2};
  const mid = {...basis,artifact_id:'reservation__seat--adr'};
  const anchor = '[justified_by tickets/adr/reservation__booking--adr@2]';
  const common = { status:'accepted', applies_to:['tickets'], revision:2, enforcement:'required' };
  const source = put('records.json',[
    {...common,kind:'adr',artifact_id:basis.artifact_id},
    {...common,kind:'adr',artifact_id:mid.artifact_id,note:anchor,upstream_refs:[basis]},
    {...common,kind:ref.kind,artifact_id:ref.artifact_id,item_id:ref.item_id,constraint_refs:[mid]},
  ]);
  const sha256 = createHash('sha256').update(readFileSync(source)).digest('hex');
  const notes = put('notes.json',{contract:'ask.decision-annotations@0.2.0',annotations:[
    {subject:mid,basis,standing:'recorded',via:'upstream',meaning:'justified_by',
      source:{namespace:'tickets',path:'records.json',anchor,sha256}},
  ]});
  const q = put('request.json',{operation:'review',ref:basis});
  for (const models of [[],['model.json']]) {
    const profile = put('profile.json',{projects:[{namespace:'tickets',root:'.',models,records:['records.json']}]});
    const result = await queryContext(profile,q,notes);
    const middle = result.entries.find(e => e.ref.artifact_id === mid.artifact_id);
    assert.equal(middle.effect,'premise');
    assert.equal(middle.classification,'background');
    assert.equal(result.entries.find(e => e.ref.kind === ref.kind).classification,'background');
  }
});

test('vocabulary lists selected current C4 terms and invalidates a page after a code change', async t => {
  const {root,model} = fixture(t);
  const {queryContext} = await import('../skills/traceability-visualization/references/context-query.mjs');
  const put = (file,doc) => { const path=join(root,file); writeFileSync(path,JSON.stringify(doc)); return path; };
  put('model.json',model);
  const profile = put('profile.json',{projects:[{namespace:'tickets',root:'.',models:['model.json']}]});
  const get = q=>queryContext(profile,put('input.json',q));
  const request = {operation:'design',view:'vocabulary',kind:'component'};
  const first = await get({...request,kind:undefined,limit:1});
  const result = await get(request);
  assert.equal(result.entries.length,1);
  const {query,kinds} = result.entries[0];
  assert.deepEqual(kinds,['component']);
  assert.equal(query.namespace,'tickets');
  assert.ok((await get(query)).entries.some(e => e.reason==='match' && e.ref.kind==='component'));
  writeFileSync(join(root,'src/action'),'changed\n');
  await assert.rejects(get(first.next),/stale query/);
  const stale = await get(request);
  assert.equal(stale.total,0);
  assert.ok(stale.gaps.includes('c4_stale'));
});

test('automatic graphs reject C4 scopes containing the generated graph', async t => {
  const {root,model}=fixture(t,draft=>draft.scopes[1].include.push('.ask/cache'));
  const {prepareDevelopmentGraph}=await import('../skills/traceability-visualization/references/development-graph.mjs');
  writeFileSync(join(root,'model.json'),JSON.stringify(model));
  mkdirSync(join(root,'.ask/models'),{recursive:true});
  writeFileSync(join(root,'.ask/models/profile.json'),JSON.stringify({
    projects:[{namespace:'tickets',root:'../..',inputs:['src'],models:['model.json']}],
  }));
  const refresh=await prepareDevelopmentGraph(root);
  await assert.rejects(refresh,/output cannot be an input/);
  assert.throws(()=>readFileSync(join(root,'.ask/cache/model-graph.json')),/ENOENT/);
});

test('the four report views keep saved and current specification counts comparable with C4 context', t => {
  const {root,model} = fixture(t);
  const put = (file, data) => writeFileSync(join(root,file),JSON.stringify(data));
  const run = (file,...args) => execFileSync(process.execPath,
    [resolve(import.meta.dirname,'../skills/traceability-visualization/references',file),...args],{cwd:root,encoding:'utf8'});
  run('work.mjs','init','tickets');
  put('model.json',model);
  put('.ask/models/profile.json',{projects:[{namespace:'tickets',root:'../..',models:['model.json'],records:['records.json']}]});
  put('records.json',[{kind:ref.kind,artifact_id:ref.artifact_id,item_id:ref.item_id,revision:2,status:'accepted'}]);
  run('traceability.mjs','--sync-graph');
  const saved = JSON.parse(run('work.mjs','view')).graphs[0];
  assert.ok(saved.models.some(r=>r.model) && saved.dependencies.some(d=>d.via==='parent'));
  const html = run('work.mjs','wiki','--format','html','--compare',saved.recorded_at);
  const data = JSON.parse(html.match(/<script id="data" type="application\/json">(.+)<\/script>/u)[1]);
  assert.deepEqual(data.before.models,[ref]);
  assert.deepEqual(data.timeline.snapshots[0].refs,[]);
  assert.equal(data.timeline.architecture,true);
});
