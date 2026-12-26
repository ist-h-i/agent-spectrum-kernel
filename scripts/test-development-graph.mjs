import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const refs = resolve(import.meta.dirname,'../skills/traceability-visualization/references');
const rule = {kind:'architecture_constraint', artifact_id:'order__summary--architecture-constraint', revision:1,
  status:'active', applies_to:['web'], enforcement:'required', note:'private business note'};
const ref = {kind:rule.kind,artifact_id:rule.artifact_id,observed_revision:1};
const code = '// @ask-implements ' + JSON.stringify({...ref,symbol:'display'})+'\nexport function display() { return "private implementation"; }';
const check = '// @trace ' + JSON.stringify(ref)+'\ntest("private selector", () => {});';
const config = {projects:[{namespace:'web',root:'.',records:['rules'],inputs:['src'],tests:['tests']}]};
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'ask-graph-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const path = file => join(root,file);
  const put = (file,body) => writeFileSync(path(file),typeof body==='string' ? body : JSON.stringify(body));
  for (const dir of ['rules','src','tests']) mkdirSync(path(dir));
  put('ask-model.json',config);
  put('rules/rule.json',rule);
  put('src/cart.js',code);
  put('tests/cart.test.js',check);
  const output = path('.agent-spectrum-kernel/model-graph.json');
  const read = ()=>readFileSync(output,'utf8');
  const run = (...args)=>spawnSync(process.execPath,[join(refs,'traceability.mjs'),...args],{cwd:root,encoding:'utf8'});
  function ok(...args) {
    const r=run(...args);
    assert.equal(r.status,0,r.stderr);
    return JSON.parse(r.stdout);
  }
  const query = q=>{
    put('query.json',{operation:'implementation',...q});
    return ok('ask-model.json','--context','query.json');
  };
  return {root,path,put,output,read,run,ok,query,sync:()=>ok('--sync-graph')};
}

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
  for (const profile of [{root:'..'},{root:root},{root:'.',inputs:['.agent-spectrum-kernel']},{root:'.',inputs:['../src']}]) {
    put('ask-model.json',{projects:[{namespace:'web',...profile}]});
    assert.notEqual(run('--sync-graph').status,0);
    assert.ok(!existsSync(output));
  }
  put('ask-model.json',config);
  const refresh=await prepareDevelopmentGraph(root);
  put('ask-model.json',{projects:[{namespace:'other',root:'.',inputs:['src']}]});
  await assert.rejects(refresh);
  assert.ok(!existsSync(output));
  put('ask-model.json',config);
  symlinkSync(path('src'),path('.agent-spectrum-kernel'),'dir');
  assert.notEqual(run('--sync-graph').status,0);
  assert.ok(!existsSync(output));
  rmSync(path('.agent-spectrum-kernel'));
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
  put('ask-model.json',{projects:[...config.projects,{namespace:'api',root:'.',records:['backend.json']}]});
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
