import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const refs = resolve(import.meta.dirname,'../skills/traceability-visualization/references');
const rule = {kind:'architecture_constraint', artifact_id:'order__summary--architecture-constraint', revision:1,
  status:'active', applies_to:['web'], enforcement:'required', note:'private business note'};
const ref = {kind:rule.kind,artifact_id:rule.artifact_id,observed_revision:1};
const code = '// @ask-implements ' + JSON.stringify({...ref,symbol:'display'})+'\nexport function display() { return "private implementation"; }';
const check = '// @trace ' + JSON.stringify(ref)+'\ntest("private selector", () => {});';
const config = {projects:[{namespace:'web',root:'../..',records:['rules'],inputs:['src'],tests:['tests']}]};
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(),'ask-graph-')));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const path = file => join(root,file);
  const put = (file,body) => writeFileSync(path(file),typeof body==='string' ? body : JSON.stringify(body));
  mkdirSync(path('.ask/models'),{recursive:true});
  for (const dir of ['rules','src','tests']) mkdirSync(path(dir));
  put('.ask/models/profile.json',config);
  put('rules/rule.json',rule);
  put('src/cart.js',code);
  put('tests/cart.test.js',check);
  const output = path('.ask/cache/model-graph.json');
  const read = ()=>readFileSync(output,'utf8');
  const run = (...args)=>spawnSync(process.execPath,[join(refs,'traceability.mjs'),...args],{cwd:root,encoding:'utf8'});
  function ok(...args) {
    const r=run(...args);
    assert.equal(r.status,0,r.stderr);
    return JSON.parse(r.stdout);
  }
  const query = q=>{
    put('query.json',{operation:'implementation',...q});
    return ok('.ask/models/profile.json','--context','query.json');
  };
  return {root,path,put,output,read,run,ok,query,sync:()=>ok('--sync-graph')};
}

// @trace {"kind":"specification","artifact_id":"development__graph--specification","item_id":"graph","observed_revision":1,"check_kind":"integration"}
test('development graph follows additions, edits and removals, independently of the saved projection', t => {
  const {path,put,output,read,ok,run,query,sync} = fixture(t);
  assert.notEqual(run('--check-graph').status,0);
  assert.ok(!existsSync(output));
  assert.equal(sync().status,'updated');
  const first = read();
  assert.doesNotMatch(first,/private|return|display\(/);
  const graph = JSON.parse(first);
  assert.equal(graph.contract,'ask.development-graph@1.0.0');
  assert.equal(graph.nodes.length,3);
  assert.deepEqual(graph.edges.map(e=>e.via).sort(),['checks','implements']);
  assert.equal(graph.edges.find(e=>e.via==='checks').status,'unverified');
  assert.equal(query({namespace:'web',path:'src/cart.js',symbol:'display'}).entries[0].classification,'required');
  const modified = statSync(output).mtimeMs;
  assert.equal(sync().status,'unchanged');
  assert.equal(ok('--check-graph').status,'current');
  assert.equal(statSync(output).mtimeMs,modified);
  put('rules/tax.json',{kind:'requirement',artifact_id:'order__tax--requirement',status:'proposed',revision:1,
    constraint_refs:[ref]});
  renameSync(path('src/cart.js'),path('src/total.js'));
  assert.notEqual(run('--check-graph').status,0);
  assert.equal(read(),first);
  assert.equal(query({view:'vocabulary',subject:'tax'}).total,1);
  assert.equal(sync().status,'updated');
  const next=JSON.parse(read());
  assert.equal(next.nodes.find(n=>n.ref.kind==='requirement').state,'unknown');
  assert.ok(next.edges.some(e=>e.via==='constraint'));
  assert.equal(next.edges.find(e=>e.via==='implements').from.path,'src/total.js');
  assert.equal(query({namespace:'web',path:'src/cart.js'}).total,0);
  put('rules/rule.json',{...rule,revision:2});
  rmSync(path('rules/tax.json'));
  const stale=sync();
  assert.equal(stale.coverage,'partial');
  assert.ok(stale.gaps.includes('unresolved_binding'));
  assert.equal(query({namespace:'web',path:'src/total.js'}).total,0);
  assert.equal(query({view:'vocabulary',subject:'tax'}).total,0);
  assert.deepEqual(JSON.parse(read()).edges.map(e=>e.status),['stale']);
  put('src/total.js','export function display() {}');
  assert.ok(sync().gaps.includes('unmapped_input'));
  assert.equal(readFileSync(path('rules/rule.json'),'utf8'),JSON.stringify({...rule,revision:2}));
});

test('automatic refresh respects fixed local scope, preserves edits and rejects unsafe output paths', async t => {
  const {root,path,put,output,read,run,sync}=fixture(t);
  const {prepareDevelopmentGraph}=await import('../skills/traceability-visualization/references/development-graph.mjs');
  for (const profile of [{root:'..'},{root:root},{root:'../..',inputs:['.agent-spectrum-kernel']},{root:'../..',inputs:['.ask/local']},{root:'../..',inputs:['../src']}]) {
    put('.ask/models/profile.json',{projects:[{namespace:'web',...profile}]});
    assert.notEqual(run('--sync-graph').status,0);
    assert.ok(!existsSync(output));
  }
  put('.ask/models/profile.json',config);
  const refresh=await prepareDevelopmentGraph(root);
  put('.ask/models/profile.json',{projects:[{namespace:'other',root:'../..',inputs:['src']}]});
  await assert.rejects(refresh);
  assert.ok(!existsSync(output));
  put('.ask/models/profile.json',config);
  symlinkSync(path('src'),path('.ask/cache'),'dir');
  assert.notEqual(run('--sync-graph').status,0);
  assert.ok(!existsSync(output));
  rmSync(path('.ask/cache'));
  sync();
  const edited=read().replace('order__summary','order__custom');
  writeFileSync(output,edited);
  assert.notEqual(run('--sync-graph').status,0);
  assert.equal(read(),edited);
  rmSync(output);
  symlinkSync(path('rules/rule.json'),output);
  assert.notEqual(run('--sync-graph').status,0);
  assert.equal(read(),JSON.stringify(rule));
});

test('graph isolates projects and flags missing definitions, unmapped code and duplicate IDs', t => {
  const {put,path,read,sync,query}=fixture(t);
  put('.ask/models/profile.json',{projects:[...config.projects,{namespace:'api',root:'../..',records:['backend.json']}]});
  put('backend.json',rule);
  put('src/cart.js',code.replace('"symbol"', '"namespace":"api","symbol"'));
  put('src/other.js','throw Error("private")');
  symlinkSync(path('rules/rule.json'),path('src/alias.js'));
  assert.ok(sync().gaps.includes('input'));
  assert.doesNotMatch(read(),/alias.js|private/);
  rmSync(path('src/alias.js'));
  assert.ok(sync().gaps.includes('unmapped_input'));
  const edge=JSON.parse(read()).edges.find(e=>e.via==='implements');
  assert.equal(edge.from.namespace,'web');
  assert.equal(edge.to.namespace,'api');
  assert.equal(query({namespace:'web',path:'src/cart.js'}).entries[0].ref.namespace,'api');
  put('backend.json',[rule,rule]);
  assert.ok(sync().gaps.includes('duplicate'));
  assert.equal(query({namespace:'web',path:'src/cart.js'}).total,0);
  assert.ok(!JSON.parse(read()).edges.some(e=>e.via==='implements'));
  rmSync(path('rules/rule.json'));
  assert.ok(sync().gaps.includes('orphan'));
});

test('only header declarations create bindings, examples in strings and block comments do not', t => {
  const {put,read,sync,query}=fixture(t);
  const annotation = code.split('\n')[0];
  put('src/cart.js','const example = `\n'+annotation+'\n`;');
  put('src/docs.ts','/*\n'+annotation+'\n*/');
  put('src/docs.py','"""Example\n'+annotation.replace('//','#')+'\n"""');
  assert.ok(sync().gaps.includes('unmapped_input'));
  assert.ok(!JSON.parse(read()).edges.some(e=>e.via==='implements'));
  assert.equal(query({namespace:'web',symbol:'display'}).total,0);
  put('src/action.py','#!/usr/bin/env python3\n# header\n'+annotation.replace('//','#')+'\ndef display(): pass');
  sync();
  assert.deepEqual(JSON.parse(read()).edges.filter(e=>e.via==='implements').map(e=>e.from.path),['src/action.py']);
});

test('external index text cannot become a saved source locator', t => {
  const {put,read,sync}=fixture(t);
  put('.ask/models/profile.json',{projects:[{namespace:'web',root:'../..',indexes:['inventory.json']}]});
  put('inventory.json',{items:[{spec_ref:{artifact_id:'order__status--specification',item_id:'pending',observed_revision:1},
    status:'accepted',source:{path:'outside.json',pointer:'private document text'}}]});
  sync();
  assert.doesNotMatch(read(),/private|outside/);
  const [node]=JSON.parse(read()).nodes;
  assert.equal(node.source.path,'inventory.json');
  assert.equal(node.state,'unknown');
});

test('the graph notices replacement evidence even when the test verdict stays the same', t => {
  const {put,read,sync,run}=fixture(t);
  sync();
  const {source_fingerprint}=JSON.parse(read());
  put('.ask/models/profile.json',{projects:[{...config.projects[0],evidence:['run.json']}]});
  const record = {source_fingerprint,namespace:'web',run_id:'first',environment:'private host',command:'private command',
    executed_at:'2026-01-01T00:00:00Z',results:[{path:'tests/cart.test.js',selector:'private selector',status:'passed'}]};
  put('run.json',record);
  sync();
  const first=JSON.parse(read());
  assert.equal(first.edges.find(e=>e.via==='checks').status,'passed');
  put('run.json',{...record,run_id:'second'});
  assert.notEqual(run('--check-graph').status,0);
  assert.equal(sync().status,'updated');
  assert.notEqual(JSON.parse(read()).digest,first.digest);
  assert.doesNotMatch(read(),/private|second/);
});

test('executable Node scripts can declare their binding after the shebang', t => {
  const {path,put,query}=fixture(t);
  rmSync(path('src/cart.js'));
  put('src/tool.mjs','#!/usr/bin/env node\n'+code);
  assert.equal(query({namespace:'web',path:'src/tool.mjs',symbol:'display'}).entries[0]?.classification,'required');
});

test('evidence tracks the exact file including BOM and malformed updates separately from the tested inputs', t => {
  const {put,sync,read,run}=fixture(t);
  put('.ask/models/profile.json',{projects:[{...config.projects[0],evidence:['run.json']}]});
  put('run.json','\uFEFF{}');
  sync();
  const {source_fingerprint}=JSON.parse(read());
  for (const body of ['{}','{','{ ']) {
    put('run.json',body);
    assert.notEqual(run('--check-graph').status,0);
    assert.equal(sync().status,'updated');
    const graph=JSON.parse(read());
    assert.equal(graph.coverage,'partial');
    assert.equal(graph.source_fingerprint,source_fingerprint);
    assert.equal(graph.evidence[0].path,'run.json');
  }
});

test('opted-in graph history records changes and reversals once, never during checks', async t => {
  const {root,path,put,read,ok,sync} = fixture(t);
  sync();
  assert.ok(!existsSync(path('.ask/config')));
  mkdirSync(path('.ask/config'));
  put('.ask/config/project.json',{version:1,project:'orders'});
  assert.equal(spawnSync('git',['init','-q'],{cwd:root}).status,0);
  ok('--check-graph');
  assert.ok(!existsSync(path('.ask/metrics')));
  sync();
  assert.equal(spawnSync('git',['check-ignore','-q','.ask/cache/model-graph.json'],{cwd:root}).status,0);
  sync();
  put('rules/tax.json',{kind:'requirement',artifact_id:'order__tax--requirement',status:'proposed',revision:1,
    constraint_refs:[ref]});
  sync();
  rmSync(path('rules/tax.json'));
  sync();
  const {readGraphHistory} = await import('../skills/traceability-visualization/references/graph-history.mjs');
  const history = readGraphHistory(root,'orders');
  assert.deepEqual(history.map(s=>[s.models.length,s.dependencies.length]),[[1,0],[2,1],[1,0]]);
  assert.equal(history[0].source_digest,history[2].source_digest);
  assert.equal(history[1].dependencies[0].to.observed_revision,1);
  assert.deepEqual(history[2].gaps,JSON.parse(read()).gaps);
  assert.doesNotMatch(JSON.stringify(history),/private|src\/cart|cart.test/);
  assert.throws(()=>readGraphHistory(root,'other'));
  const last = history.at(-1);
  put('.ask/metrics/'+Date.parse(last.recorded_at)+'-'+last.source_digest+'.json',{...last,models:[]});
  assert.throws(()=>readGraphHistory(root,'orders'));
});

test('refresh preserves concurrent edits and refuses changed opt-in or redirected history', async t => {
  const {root,path,put,read,run,sync} = fixture(t);
  const {prepareDevelopmentGraph} = await import('../skills/traceability-visualization/references/development-graph.mjs');
  const before = await prepareDevelopmentGraph(root);
  mkdirSync(path('.ask/config'));
  put('.ask/config/project.json',{version:1,project:'orders'});
  await assert.rejects(before());
  put('.ask/config/project.json',{version:1,project:'orders',external:true});
  assert.notEqual(run('--sync-graph').status,0);
  rmSync(path('.ask/config/project.json'));
  sync();
  const original = read();
  put('.ask/config/project.json',{version:1,project:'orders'});
  put('rules/rule.json',{...rule,revision:2});
  symlinkSync(path('rules'),path('.ask/metrics'),'dir');
  assert.notEqual(run('--sync-graph').status,0);
  assert.equal(read(),original);
});
