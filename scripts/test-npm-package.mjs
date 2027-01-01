import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { managedSetupIdentities } from './ask-setup-apply-state.mjs';
import { buildNpmPackage, runtimePackageFiles } from './build-npm-package.mjs';
import { buildAgentsBlock, replaceOrAppendManagedBlock } from './installer-lifecycle.mjs';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const run=(exe,args,options={})=>spawnSync(exe,args,{encoding:'utf8',maxBuffer:8*1024*1024,...options});
const okay=r=>{assert.equal(r.status,0,r.stderr||r.stdout);return r.stdout;};

// @trace {"kind":"architecture_constraint","artifact_id":"distribution__ownership--architecture-constraint","observed_revision":1,"check_kind":"unit"}
test('managed block refresh preserves project-owned boundaries and stays byte-identical', () => {
  const oldBlock = buildAgentsBlock('Old kernel rules').trimEnd();
  const nextBlock = buildAgentsBlock('New kernel rules');
  for (const [before, after] of [
    ['# Project instructions\n\n', '\n'],
    ['# Project instructions\r\n\r\n', '\r\n\r\n    Indented project text.\r\n'],
    ['', ''],
  ]) {
    const first = replaceOrAppendManagedBlock(before + oldBlock + after, nextBlock, true);
    assert.equal(first, before + nextBlock.trimEnd() + after);
    assert.equal(replaceOrAppendManagedBlock(first, nextBlock, true), first);
  }
});

// @trace {"kind":"specification","artifact_id":"distribution__package--specification","observed_revision":1,"item_id":"package","check_kind":"integration"}
test('actual npm archive: linked CLI, Gitless persistent workspace and adoption', {timeout:120000},()=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'ask-package-test-')));
  try {
    const built=buildNpmPackage(ROOT);
    assert.ok(built.entries.length>0);
    for(const e of built.entries) assert.ok(!/^scripts\/(?:test-|test-fixtures\/)|^\.github\/|^dist\/|^benchmarks\/results\//u.test(e.path),e.path);
    // References in shipped instructions can also name local project files.
    const checkout=join(root,'configured-source');
    cpSync(join(ROOT,'dist'),checkout,{recursive:true});
    const clean=runtimePackageFiles(checkout);
    for(const local of ['.ask/README.md','.ask/models/profile.json','.ask/config/project.json','.ask/models/records.json','.ask/cache/model-graph.json','.ask/decisions/decision.json','.ask/local/codex-metrics.json',
      '.ask/history/change.json','.ask/issues/open.json','.ask/metrics/snapshot.json',
      'ask-model.json','ask-work/config.json','ask-work/records.json','.agent/review-context.md',
      '.agent-spectrum-kernel/model-graph.json','.agents/local.md','.codex/hooks.json','.claude/settings.json',
      'docs/ai/metrics/events.jsonl','docs/ai/reports/private.md']) {
      appendFileSync(join(checkout,'AGENTS.md'),'\n`'+local+'`\n');
      mkdirSync(dirname(join(checkout,local)),{recursive:true});
      writeFileSync(join(checkout,local),'{}');
    }
    assert.deepEqual(runtimePackageFiles(checkout),clean);
    writeFileSync(join(checkout,'docs/ai/implementation-context.md'),'---\ncontext_status: initialized\n---\n');
    assert.throws(()=>runtimePackageFiles(checkout),/expected an empty project template/);
    const pack=JSON.parse(okay(run('npm',['pack','--ignore-scripts','--json','--pack-destination',root],{cwd:ROOT,env:{...process.env,npm_config_cache:join(root,'npm-cache')}})))[0];
    const published=pack.files.map(f=>f.path);
    assert.ok(!published.includes('dist/scripts/prepare-historical-full-test-root.mjs'));
    assert.deepEqual([...published].sort(),['LICENSE','README.ja.md','README.md','package.json','bin/ask.mjs',
      'dist/npm-runtime-inventory.json',...built.entries.map(e=>'dist/'+e.path)].sort());
    assert.ok(published.includes('dist/docs/npm-distribution.md'));assert.ok(published.includes('dist/docs/npm-distribution-ja.md'));
    for (const asset of ['docs/engineering-experiments-ja.md', 'scripts/semantic-id.mjs', 'scripts/practical-ablation.mjs', 'skills/review-code-health/references/prevention.md',
      'adapters/claude-code/project/.claude/rules/ask-reader-output.md',
      'skills/ask-japanese-writing/references/check.mjs', 'skills/ask-japanese-writing/references/ui-and-notifications.md',
      'skills/ask-ui-build/references/text-check.mjs', 'skills/ask-ui-build/references/rendered-checks.md', 'skills/ask-ui-review/references/review-questions.md',
      'skills/ui-ux-design/references/visual-direction.md', 'skills/ask-ui-build/references/graphics-and-playback.md',
      'skills/grill-design/references/prototype.mjs', 'skills/doubt-driven-development/references/measure.mjs',
      'skills/test-first-verification/references/state-space.mjs', 'skills/test-first-verification/references/runtime-check.mjs',
      'skills/test-first-verification/references/last-seat/acceptance.json', 'schemas/architecture-model.schema.json', 'skills/architecture-modeling/references/architecture-model.mjs',
      'skills/architecture-modeling/references/views.mjs', 'skills/engineering-documentation-generation/references/diagram-selection.md',
      'scripts/decision-eval-worker.mjs', 'scripts/decision-eval.mjs', 'scripts/decision-eval-cases.mjs', 'scripts/decision-outcomes.mjs',
      ...['answer','grader','generator'].map(name=>'docs/fixtures/decision-support/response-schemas/'+name+'.schema.json'),
      'scripts/product-history.mjs', 'docs/fixtures/decision-support/snapshots.json',
      'scripts/product-support.mjs', 'scripts/product-support-view.mjs', 'docs/fixtures/decision-support/plans.json',
      'docs/decision-cycle-evaluation.md', 'docs/product-support.md',
      'docs/decision-support.md', 'docs/decision-outcomes.md', 'docs/fixtures/decision-support/outcomes.json',
      'skills/requirement-grill/references/question-handbook.md',
      'skills/traceability-visualization/references/topics.mjs', 'skills/traceability-visualization/references/schemas/topic.schema.json',
      'skills/traceability-visualization/references/decision-proposal.mjs',
      'skills/traceability-visualization/references/decision-impact.mjs', 'skills/traceability-visualization/references/decision-view.js',
      'skills/traceability-visualization/references/schemas/decision-impact.schema.json',
      'skills/traceability-visualization/references/context-query.mjs',
      'skills/traceability-visualization/references/context-architecture.mjs',
      'skills/traceability-visualization/references/context-guide.md',
      'skills/traceability-visualization/SKILL.md', 'skills/traceability-visualization/references/traceability.mjs',
      'skills/code-visualization/references/design-preview.mjs', 'skills/spec-driven-development/references/examples/javascript/candidate-preview.mjs']) {
      assert.ok(published.includes('dist/'+asset),asset);
    }
    assert.ok(published.includes('bin/ask.mjs'));assert.ok(published.includes('dist/npm-runtime-inventory.json'));
    assert.ok(!published.some(p=>/review-ceiling-v1\/calibration-(report\.md|summary\.json)$/.test(p)));
    assert.ok(!published.some(p=>p.startsWith('dist/benchmarks/fixtures/') || p.includes('/stages/')
      || p.includes('/evaluator/') || p.includes('/evaluator-v2/') || p.endsWith('/scripts/ask-benchmark.mjs')));
    assert.ok(!published.some(p=>p.includes('/.git/')||p.startsWith('scripts/')||p.startsWith('.github/')));
    const app=join(root,'application');mkdirSync(app);writeFileSync(join(app,'package.json'),' {"name":"ask-local-install-test","private":true} ');
    okay(run('npm',['install','--ignore-scripts','--no-audit','--no-fund',join(root,pack.filename)],{cwd:app,env:{...process.env,npm_config_cache:join(root,'npm-cache')}}));
    const linked=join(app,'node_modules','.bin','ask');
    const metadata=JSON.parse(readFileSync(join(app,'node_modules','@hiroshi.inoue','agent-spectrum-kernel','package.json'),'utf8'));
    assert.equal(metadata.license,'MIT');assert.equal(metadata.private,undefined);assert.equal(metadata.publishConfig.access,'public');
    assert.match(readFileSync(join(app,'node_modules','@hiroshi.inoue','agent-spectrum-kernel','LICENSE'),'utf8'),/MIT License/);
    const trace=join(app,'node_modules','@hiroshi.inoue','agent-spectrum-kernel','dist/skills/traceability-visualization/references');
    const scoped=join(root,'model-project');
    mkdirSync(join(scoped,'.ask/models'),{recursive:true});
    writeFileSync(join(scoped,'.ask/models/profile.json'),JSON.stringify({projects:[{namespace:'local',root:'../..',inputs:['app.js']}]}));
    writeFileSync(join(scoped,'app.js'),'export const answer=42;');
    const graph=JSON.parse(okay(run(process.execPath,[join(trace,'traceability.mjs'),'--sync-graph'],{cwd:scoped})));
    assert.equal(graph.status,'updated');
    assert.ok(graph.gaps.includes('unmapped_input'));
    const query=join(root,'review.json');
    writeFileSync(query,JSON.stringify({operation:'review',view:'vocabulary',namespace:'orders',kind:'adr'}));
    const vocab=JSON.parse(okay(run(process.execPath,[join(trace,'traceability.mjs'),join(trace,'example/projects.json'),'--context',query],{cwd:app})));
    assert.equal(vocab.entries[0].query.subject,'price-calculation');
    writeFileSync(query,JSON.stringify(vocab.entries[0].query));
    const context=JSON.parse(okay(run(process.execPath,[join(trace,'traceability.mjs'),join(trace,'example/projects.json'),'--context',query],{cwd:app})));
    assert.ok(context.entries.some(e=>e.ref.namespace==='web'&&e.classification==='required'));
    const version=okay(run(process.execPath,[linked,'--version'],{cwd:app})).trim();assert.equal(version,metadata.version);
    const help=okay(run(process.execPath,[linked,'--help']));
    assert.match(help,/ask init/);
    assert.match(help,/daily/);
    assert.match(help,/organizational/);
    assert.match(okay(run(process.execPath,[linked,'setup','--help'])),/--profile/);
    assert.notEqual(run(process.execPath,[linked,'does-not-exist']).status,0);
    // No git executable is reachable by the application command. Node uses its
    // absolute path, so this also catches subprocess reliance on shell commands.
    const path=join(root,'node-only');mkdirSync(path);symlinkSync(process.execPath,join(path,'node'));
    const env={...process.env,PATH:path};const workspace=join(root,'persistent');
    const created=JSON.parse(okay(run(process.execPath,[linked,'init','--workspace',workspace],{env})));
    assert.equal(created.source_kind,'filesystem_snapshot');assert.match(created.source_revision,/^sha256:[a-f0-9]{64}$/u);
    assert.ok(existsSync(join(workspace,'source','.ask-source-version.json')));
    assert.ok(!existsSync(join(workspace,'source','.git')));
    assert.notEqual(run(process.execPath,[linked,'init','--workspace',workspace],{env}).status,0);
    const target=join(root,'target');mkdirSync(target);writeFileSync(join(target,'README.md'),'# Target\n');
    const plan=join(workspace,'state','setup-plan.json');
    const invoke=args=>run(process.execPath,[linked,'--workspace',workspace,...args],{env});
    const guidance=okay(invoke(['setup','recommend','--target',target,'--adapter','codex']));
    assert.match(guidance,/daily/);
    assert.match(guidance,/organizational/);
    assert.match(guidance,/apply --plan/);
    const planned=JSON.parse(okay(invoke(['setup','plan','--target',target,'--adapter','codex','--output',plan,'--json'])));
    assert.deepEqual(planned.selection,{adapter:'codex',profile:'daily'});
    assert.equal(existsSync(join(target,'.agent-spectrum-kernel')),false);
    const applied=JSON.parse(okay(invoke(['setup','apply','--target',target,'--plan',plan,'--json'])));
    assert.equal(applied.status,'applied');
    const {selected_skills}=JSON.parse(readFileSync(join(target,'.agent-spectrum-kernel','codex-install-state.json'),'utf8'));
    for(const skill of ['ui-ux-design','ask-ui-build','ask-ui-review','ask-japanese-writing']){
      assert.ok(selected_skills.includes(skill),skill);
      assert.ok(existsSync(join(target,'.agents','skills',skill,'SKILL.md')),skill);
    }
    const check=join(target,'.agents','skills','ask-japanese-writing','references','check.mjs');
    const lint=JSON.parse(okay(run(process.execPath,[check,'--kind','ui','-'],{cwd:target,env,input:'送信'})));
    assert.deepEqual(lint.warnings,[]);
    assert.equal(managedSetupIdentities(target)[0].source_revision,created.source_revision);
    const source=join(workspace,'source');
    const audit=JSON.parse(okay(run(process.execPath,[linked,'--workspace',workspace,'findings','audit',
      '--project',source,'--selection','-'],{env,input:'["skills/requirement-grill/SKILL.md"]'})));
    assert.equal(audit.authority_implied,false);
    for(const script of ['grill-design/references/prototype.mjs','doubt-driven-development/references/measure.mjs',
      'test-first-verification/references/last-seat/model.mjs']) {
      const out=okay(run(process.execPath,[join(source,'skills',script)],{env,cwd:app}));
      assert.ok(out.trim(),script);
    }
    const challenges=JSON.parse(okay(invoke(['evaluate','task-list'])));
    assert.equal(challenges.length, new Set(challenges.map(task=>task.catalog_id)).size);
    assert.ok(challenges.some(task=>task.id==='hi-financial-state-integrity' && task.catalog_id==='ASK-003' && task.difficulty==='hard'));
    assert.ok(challenges.some(task=>task.id==='implementation-timeline-restore' && task.catalog_id==='ASK-033'));
    assert.ok(challenges.some(task=>task.id==='implementation-workspace-upgrade' && task.catalog_id==='ASK-034'));
    assert.ok(challenges.some(task=>task.id==='implementation-clearing-cutover' && task.catalog_id==='ASK-035' && task.difficulty==='expert'));
    assert.ok(challenges.some(c=>c.id==='rc01-shared-review-platform'));
    assert.ok(challenges.some(c=>c.id==='ch08-growth-workspace'));
    const selected=JSON.parse(okay(invoke(['evaluate','task-prepare','--id','mn-build-option-update','--root',join(root,'one-task')])));
    assert.equal(selected.task_id,'mn-build-option-update');
    assert.ok(existsSync(selected.task_file));
    assert.ok(existsSync(join(selected.working_directory,'build.config.json')));
    const clearing=JSON.parse(okay(invoke(['evaluate','task-prepare','--id','ASK-035','--root',join(root,'clearing')])));
    assert.equal(clearing.task_id,'implementation-clearing-cutover');
    assert.ok(existsSync(join(clearing.working_directory,'data/service-save.json')));
    assert.ok(!existsSync(join(workspace,'source','benchmarks','challenge-candidates','ceiling-v4-continuity')));
    assert.ok(existsSync(join(workspace,'source','benchmarks','challenge-candidates','ui-reconstruction-v1','workspace','task.md')));
    assert.ok(!existsSync(join(workspace,'source','benchmarks','challenge-candidates','ui-reconstruction-v1','evaluator-v2','score.mjs')));
    assert.ok(existsSync(join(workspace,'source','benchmarks','challenge-candidates','review-ceiling-v1','workspace','task.md')));
    assert.ok(existsSync(join(target,'.agent-spectrum-kernel','codex-install-state.json')));
    const copy=readFileSync(join(workspace,'source','skills','review-router','SKILL.md'));
    rmSync(join(app,'node_modules'),{recursive:true});rmSync(join(root,'npm-cache'),{recursive:true,force:true});
    // The initialized runtime survives removal of the temporary npm installation.
    const durable=join(workspace,'source','scripts','ask-package-cli.mjs');
    assert.equal(okay(run(process.execPath,[durable,'--version'],{env})).trim(),version);
    assert.deepEqual(readFileSync(join(workspace,'source','skills','review-router','SKILL.md')),copy);
    console.log(JSON.stringify({npm_archive_bytes:pack.size,unpacked_bytes:pack.unpackedSize,files:pack.entryCount,runtime_bytes:built.total_bytes}));
  }finally{rmSync(root,{recursive:true,force:true});}
});
