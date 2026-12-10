import test from 'node:test';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,renameSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {canonicalDigest} from './content-addressed-store.mjs';
import {verifyAssetRegistry} from './asset-registry.mjs';
import {advanceSupervisedInstructionLoop,inspectSupervisedInstructionLoop} from './supervised-instruction-loop.mjs';
import {readRunJournal, appendRunJournal} from './instruction-run-journal.mjs';
import {componentLoopFixture} from './test-helpers-instruction-loop-component.mjs';
import {planEnvironmentTargetApply,applyEnvironmentTargetPlan} from './environment-target.mjs';
import {supervisedEnvironmentReceipt} from './instruction-loop-environment-approval.mjs';
import {exportInstructionEnvironment,instructionBytesDigest} from './instruction-environment.mjs';
import {writeFileSync, mkdirSync, chmodSync} from 'node:fs';
import {practicalReportingGraderPins} from './practical-reporting-grader.mjs';
import {fullPracticalControllerPins,prepareFullPracticalInstructionSelection} from './instruction-loop-practical-runtime.mjs';
import {createComponentInstructionLoopConfiguration, createComponentInstructionLoopRuntime} from './instruction-loop-component-runtime.mjs';
import {inspectAblation} from './practical-ablation.mjs';
import {createClaudePracticalCommand} from './practical-claude-adapter.mjs';
const approve=s=>({disposition:'approved',packet_digest:canonicalDigest(s.pending_gate),reason:'Synthetic exact human decision.'});

function claudeTrialFixture(t) {
  const version = '2.1.318', model = 'claude-sonnet-4-6';
  const f = componentLoopFixture(t,'claude',{cli_version:version,model});
  const executable = join(f.workspaceRoot, 'fake-claude');
  const marker = join(f.workspaceRoot, 'claude-was-started');
  writeFileSync(executable, `#!${process.execPath}
const assert = require('node:assert/strict');
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args[0] === '--version') {
  assert.equal(process.env.CLAUDE_CODE_OAUTH_TOKEN, undefined);
  assert.equal(process.env.ANTHROPIC_API_KEY, undefined);
  console.log('${version} (Claude Code)');
  process.exit(0);
}
fs.appendFileSync(${JSON.stringify(marker)}, 'trial\\n');
assert.equal(process.env.CLAUDE_CODE_OAUTH_TOKEN, undefined);
assert.equal(process.env.ANTHROPIC_API_KEY, 'synthetic-claude-fixture');
assert.ok(args.includes('--restricted') && args.includes('--bare') && args.includes('--no-session-persistence'));
assert.equal(args[args.indexOf('--tools') + 1], 'Read,Glob,Grep,Skill,Edit,Write');
assert.ok(args[args.indexOf('--disallowedTools') + 1].split(',').includes('Bash'));
assert.equal(fs.readFileSync('task.md', 'utf8'), 'Write the public answer.\\n');
assert.match(fs.readFileSync(0, 'utf8'), /"task.md"/);
fs.writeFileSync('answer.txt', 'approved public answer\\n');
const candidate = fs.readFileSync('.claude/skills/new-local/SKILL.md','utf8').includes('Check the actual boundary.');
console.log(JSON.stringify({type:'result',subtype:'success',is_error:false,
  structured_output:{summary:'Answer written.'},
  usage:candidate ? {output_tokens:2} : {input_tokens:3,output_tokens:2,cache_creation_input_tokens:5,cache_read_input_tokens:7}}));
`);
  chmodSync(executable, 0o700);
  const spec = f.profile.practical.cases[0];
  const task = join(f.workspaceRoot, 'task.md');
  writeFileSync(task, 'Write the public answer.\n');
  spec.grader = {...f.profile.practical.conditions.baseline.command};
  spec.grader.argv = [process.execPath,spec.grader.pins[0].path];
  writeFileSync(spec.grader.pins[0].path, `import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
assert.equal(process.env.CLAUDE_CODE_OAUTH_TOKEN, undefined);
assert.equal(process.env.ANTHROPIC_API_KEY, undefined);
process.exit(readFileSync('answer.txt', 'utf8') === 'approved public answer\\n' ? 0 : 1);
`);
  spec.grader.pins[0].digest = instructionBytesDigest(readFileSync(spec.grader.pins[0].path));
  spec.files = [{source:task,target:'task.md',digest:instructionBytesDigest(readFileSync(task))}];
  f.profile.policy.catalog[0].public_input_digest = canonicalDigest(spec.files.map(({target,digest})=>({target,digest})));
  const claude = {executable, executable_digest:instructionBytesDigest(readFileSync(executable)),
    model, reasoning:'low', task_file:'task.md', timeout_ms:5000};
  f.profile.practical.conditions = Object.fromEntries(['baseline','candidate'].map(id => [id, {
    context:{...f.profile.practical.conditions[id].context,cli_version:version,model:claude.model,reasoning:claude.reasoning}, claude:{...claude},
  }]));
  writeFileSync(f.profilePath, JSON.stringify(f.profile));
  return {...f, marker, executable};
}

test('Claude practical trials dispatch only after case approval, grade output, and reopen saved receipts without replay', async t => {
  const f = claudeTrialFixture(t);
  const auth = {...process.env, ANTHROPIC_API_KEY:'synthetic-claude-fixture', CLAUDE_CODE_OAUTH_TOKEN:'unused-synthetic-oauth'};
  const author = join(f.workspaceRoot,'fake-codex-author');
  const {response} = f.profile.candidate.authoring.provider;
  writeFileSync(author, `#!${process.execPath}
const assert = require('node:assert/strict');
const fs = require('node:fs');
assert.equal(process.env.ANTHROPIC_API_KEY,undefined);
assert.equal(process.env.CLAUDE_CODE_OAUTH_TOKEN,undefined);
const request = JSON.parse(fs.readFileSync(0,'utf8').trim().split('\\n').at(-1));
fs.writeFileSync(process.argv[process.argv.indexOf('-o')+1],
  JSON.stringify({...${JSON.stringify(response)},request_digest:request.request_digest}));
`);
  chmodSync(author,0o700);
  f.profile.candidate.authoring.provider = {kind:'codex',executable:author,timeout_ms:5000};
  writeFileSync(f.profilePath,JSON.stringify(f.profile));
  const config = createComponentInstructionLoopConfiguration(f.profilePath);
  writeFileSync(f.configPath, JSON.stringify(config));
  const cli = join(import.meta.dirname, 'supervised-instruction-loop-cli.mjs');
  const invoke = (action, ...args) => {
    const r = spawnSync(process.execPath, [cli,action,'--root',f.root,...args], {encoding:'utf8',env:auth});
    assert.equal(r.status,0,r.stderr);
    return JSON.parse(r.stdout);
  };
  const initial = invoke('advance','--config',f.configPath,'--allow-model-calls');
  assert.equal(initial.status,'awaiting_evaluation_approval');
  assert.equal(existsSync(f.marker),false);
  const decision = approve(initial);
  const completed = invoke('advance','--config',f.configPath,'--decision',decision.disposition,'--packet',decision.packet_digest,
    '--reason',decision.reason,'--allow-model-calls');
  assert.equal(completed.status,'awaiting_change_approval');
  const attempts = completed.report.all_attempts;
  assert.equal(attempts.length,2);
  assert.ok(attempts.every(a => a.observation.outcome === 'pass'));
  assert.deepEqual(attempts.map(a => a.original_result.output.root_usage), [
    {input_tokens:15,output_tokens:2,cached_input_tokens:7}, {input_tokens:null,output_tokens:2,cached_input_tokens:null},
  ]);
  assert.equal(readFileSync(f.marker,'utf8'),'trial\ntrial\n');
  const reopened = invoke('status');
  assert.deepEqual(reopened.report,completed.report);
  assert.equal(readFileSync(f.marker,'utf8'),'trial\ntrial\n');
});

test('only the authorized Claude trial worker inherits Claude credentials', t => {
  const f = componentLoopFixture(t);
  const path = join(f.workspaceRoot,'credential-worker.mjs');
  writeFileSync(path, `import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {canonicalDigest} from ${JSON.stringify(new URL('./content-addressed-store.mjs',import.meta.url).href)};
const [action,request,result] = process.argv.slice(2);
const job = JSON.parse(readFileSync(request));
const credential = action === 'execute' && job.kind === 'trial' ? 'synthetic-claude-fixture' : undefined;
assert.equal(process.env.ANTHROPIC_API_KEY,credential);
if (action !== 'execute' || job.persist) writeFileSync(result,JSON.stringify({request_digest:canonicalDigest(job),status:'completed',output:{}}));
`);
  const runtimeModule = new URL('./instruction-loop-command-runtime.mjs',import.meta.url).href;
  const script = `import assert from 'node:assert/strict';
import {createPracticalEvaluationCommandRuntime} from ${JSON.stringify(runtimeModule)};
const [path, digest, root] = process.argv.slice(1);
const command = {argv:[process.execPath,path,'execute'],inspect_argv:[process.execPath,path,'inspect'],pins:[{path,digest}],model_calls:true};
const runtime = createPracticalEvaluationCommandRuntime({definition:{claude_trial_auth:true,commands:{trial:command,assess:command}},modelCallsAuthorized:true});
assert.equal((await runtime.trial({kind:'trial',persist:true},{root})).status,'completed');
assert.equal((await runtime.assess({kind:'assess',persist:true},{root})).status,'completed');
assert.equal((await runtime.trial({kind:'trial',persist:false},{root})).status,'completed');
`;
  const r = spawnSync(process.execPath,['--input-type=module','-e',script,path,instructionBytesDigest(readFileSync(path)),f.workspaceRoot],
    {encoding:'utf8',env:{...process.env,ANTHROPIC_API_KEY:'synthetic-claude-fixture'}});
  assert.equal(r.status,0,r.stderr);
});

test('Claude task port rejects incompatible adapters, caller commands and unlisted tasks during configuration', t => {
  const f = claudeTrialFixture(t);
  for (const [mutate,error] of [
    [p=>{p.adapter='codex';},/Claude instruction environment/],
    [p=>{p.practical.conditions.baseline.command={};},/choose one/],
    [p=>{p.practical.conditions.baseline.claude.model='sonnet';},/versioned Claude model ID/],
    [p=>{p.practical.conditions.baseline.claude.task_file='other.md';},/public input inventory/],
    [p=>{p.practical.conditions.baseline.context.task_prompt={target:'.claude/commands/current.md',digest:canonicalDigest('different prompt')};},
      /standard Claude trials use the shared public task file/],
    [p=>{const c=p.practical.cases[0];c.files.push({source:c.grader.pins[0].path,target:'renamed.txt',digest:c.grader.pins[0].digest});},
      /public case contains private grader material/],
  ]) {
    const p = structuredClone(f.profile);
    mutate(p);
    writeFileSync(f.profilePath,JSON.stringify(p));
    assert.throws(()=>createComponentInstructionLoopConfiguration(f.profilePath),error);
  }
  assert.equal(existsSync(f.marker),false);
});

test('Claude task dispatch distinguishes preflight refusal and uncertain results, and cannot replay a receipt', t => {
  const f = claudeTrialFixture(t);
  const {claude} = f.profile.practical.conditions.baseline;
  const invoke = (name, options, {authorized='1', apiKey='', token=''} = {}) => {
    const control = join(f.workspaceRoot,name);
    const workspace = join(control,'workspace');
    mkdirSync(workspace,{recursive:true});
    writeFileSync(join(workspace,'task.md'),'Example public task.\n');
    const command = createClaudePracticalCommand({settingsPath:join(control,'settings.json'),options,version:'2.1.318',evidenceKind:'synthetic'});
    const digest = canonicalDigest(name);
    const values = {evaluation_control_root:control,evaluation_request_digest:digest,evaluation_command_digest:digest,
      evaluation_invocation_digest:digest,evaluation_command_role:'task'};
    const [bin,...argv] = command.argv.map(arg => arg.replace(/\{([^}]+)\}/gu,(_,key)=>values[key]));
    const run = () => spawnSync(bin,argv,{cwd:workspace,encoding:'utf8',env:{...process.env,ANTHROPIC_API_KEY:apiKey,
      CLAUDE_CODE_OAUTH_TOKEN:token,ASK_LOOP_MODEL_CALLS_AUTHORIZED:authorized}});
    return {run,receipt:join(control,'task-claude-provider.json'),summary:join(control,'task-claude-summary.json')};
  };
  const auth = {apiKey:'synthetic-auth'};
  const unauthorized = invoke('unauthorized',claude,{...auth,authorized:'0'});
  assert.equal(unauthorized.run().status,1);
  assert.equal(existsSync(unauthorized.receipt),false);
  const missing = invoke('oauth-only',claude,{token:'unused-synthetic-oauth'});
  assert.equal(missing.run().status,1);
  let value = JSON.parse(readFileSync(missing.receipt));
  assert.equal(value.failure,'authentication_environment_unavailable');
  assert.equal(value.terminal,true);
  assert.equal(value.local.spawn_observed,false);
  const drift = invoke('binary-drift',{...claude,executable_digest:canonicalDigest('changed')},auth);
  assert.equal(drift.run().status,1);
  value = JSON.parse(readFileSync(drift.receipt));
  assert.equal(value.failure,'executable_verification_failed');
  assert.equal(value.local.spawn_observed,false);
  assert.equal(existsSync(f.marker),false);

  writeFileSync(f.executable,`#!${process.execPath}\nconst fs=require('node:fs');\nif(process.argv[2]==='--version'){console.log('2.1.318 (Claude Code)');process.exit(0);}\nfs.readFileSync(0);fs.appendFileSync(${JSON.stringify(f.marker)},'trial\\n');console.log('unstructured reply');\n`);
  const observed = {...claude,executable_digest:instructionBytesDigest(readFileSync(f.executable))};
  const uncertain = invoke('bad-result',observed,auth);
  assert.equal(uncertain.run().status,1);
  const retained = readFileSync(uncertain.receipt,'utf8');
  value = JSON.parse(retained);
  assert.equal(value.failure,'invalid_provider_result');
  assert.equal(value.terminal,false);
  assert.equal(value.local.exit_code,0);
  assert.equal(value.observation.metrics.input_tokens,null);
  assert.equal(retained.includes(auth.apiKey),false);
  assert.equal(existsSync(uncertain.summary),false);
  assert.equal(uncertain.run().status,1);
  assert.equal(readFileSync(uncertain.receipt,'utf8'),retained);
  assert.equal(readFileSync(f.marker,'utf8'),'trial\n');

  const replacementModel='claude-opus-4-6';
  writeFileSync(f.executable,`#!${process.execPath}\nif(process.argv[2]==='--version'){console.log('2.1.318 (Claude Code)');process.exit(0);}\nrequire('node:fs').readFileSync(0);console.log(JSON.stringify({type:'result',subtype:'success',is_error:false,structured_output:{summary:'Done'},modelUsage:{'${replacementModel}':{outputTokens:3}}}));\n`);
  const mismatched = invoke('different-model',{...claude,executable_digest:instructionBytesDigest(readFileSync(f.executable))},auth);
  assert.equal(mismatched.run().status,1);
  value = JSON.parse(readFileSync(mismatched.receipt));
  assert.equal(value.terminal,true);
  assert.equal(value.failure,'configured_model_not_reported');
  assert.equal(value.local.exit_code,0);
  assert.deepEqual(value.observation.reported_model_ids,[replacementModel]);

  const modelUsage=Object.fromEntries([...Array.from({length:16},(_,i)=>'claude-aux-'+i),claude.model].map(model=>[model,{outputTokens:1}]));
  writeFileSync(f.executable,`#!${process.execPath}\nif(process.argv[2]==='--version'){console.log('2.1.318 (Claude Code)');process.exit(0);}\nrequire('node:fs').readFileSync(0);console.log(JSON.stringify({type:'result',subtype:'success',is_error:false,structured_output:{summary:'Done'},modelUsage:${JSON.stringify(modelUsage)}}));\n`);
  const manyModels = invoke('many-models',{...claude,executable_digest:instructionBytesDigest(readFileSync(f.executable))},auth);
  assert.equal(manyModels.run().status,0);
  value = JSON.parse(readFileSync(manyModels.receipt));
  assert.equal(value.observation.reported_model_ids.length,16);
  assert.equal(value.observation.reported_model_ids[0],claude.model);
});
test('component profiles pin the transitive isolated-grade controller',t=>{
  const f=componentLoopFixture(t),config=createComponentInstructionLoopConfiguration(f.profilePath);
  assert.ok(f.profile.practical.cases.every(c=>!c.reporting_grader));
  const fullPins=fullPracticalControllerPins();
  for(const source of practicalReportingGraderPins()){
    assert.ok(config.runtime.source_pins.some(p=>p.path===source.path&&p.digest===source.digest));
    assert.ok(fullPins.some(p=>p.path===source.path&&p.digest===source.digest));
  }
  for(const name of ['practical-isolated-grade-continuation.mjs','practical-isolated-grade-continuation-cli.mjs','instruction-loop-source-application.mjs','instruction-loop-source-binding.mjs','instruction-loop-full-candidate.mjs'])assert.ok(config.runtime.source_pins.some(p=>p.path.endsWith('/'+name)));
});
test('trust fields cannot override a component store or application identity',t=>{
  const f=componentLoopFixture(t),profile=structuredClone(f.profile);profile.environmentTrust.storeRoot=f.target;
  const path=join(f.workspaceRoot,'invalid-trust.json');writeFileSync(path,JSON.stringify(profile));
  assert.throws(()=>createComponentInstructionLoopConfiguration(path),/unsupported environment trust option/);assert.equal(existsSync(profile.stateRoot),false);
});
for(const track of ['codex','claude'])test(`${track}: actual component authoring, whole Eval, approved apply and restore complete without mocked lifecycle stages`,async t=>{
  const f=componentLoopFixture(t,track),prefix=track==='codex'?'.agents':'.claude';
  let s=await f.run();assert.equal(s.status,'awaiting_evaluation_approval',JSON.stringify(readRunJournal(f.root).events.at(-1).detail));assert.equal(existsSync(join(f.target,prefix,track==='codex'?'prompts/automatic.md':'commands/automatic.md')),false);
  const generated=s.pending_gate.packet.candidate;assert.equal(generated.components.length,2);assert.equal(generated.candidate_assets.length,3);
  s=await f.run({decision:approve(s)});assert.equal(s.status,'awaiting_change_approval');assert.equal(s.report.all_attempts.length,2);
  assert.ok(s.report.all_attempts.every(a=>a.observation.outcome==='pass'));
  s=await f.run({decision:approve(s)});assert.equal(s.status,'completed');assert.equal(s.final.outcome,'applied');
  assert.equal(readFileSync(join(f.target,prefix,'skills/new-local/SKILL.md'),'utf8'),'Check the actual boundary.\n');
  const fresh=join(f.target,prefix,track==='codex'?'prompts/automatic.md':'commands/automatic.md');assert.equal(existsSync(fresh),true);
  assert.equal(readFileSync(join(f.target,'README.md'),'utf8'),'Unrelated owner content.\n');
  s=await f.run({requestRestore:true});assert.equal(s.status,'awaiting_change_approval');s=await f.run({decision:approve(s)});
  assert.equal(s.final.outcome,'restored');assert.equal(existsSync(fresh),false);
  assert.equal(readFileSync(join(f.target,prefix,'skills/new-local/SKILL.md'),'utf8'),'New root Skill.\n');
});
test('public target APIs reject preview-handle application and changed actual plans before any write',async t=>{
  const f=componentLoopFixture(t),plan=f.runtime.plan,apply=f.runtime.apply;let previewChecked=false,driftChecked=false;
  const options=(root,phase,approvedPlan)=>({...f.profile.environmentTrust,storeRoot:f.storeRoot,targetRoot:f.target,supervisedRoot:root,supervisedPhase:phase,
    receiptObjectDigest:supervisedEnvironmentReceipt(readRunJournal(root).state),supervisedPlanDigest:approvedPlan?.environment_plan_digest});
  f.runtime.plan=async(job,context)=>{
    const p=planEnvironmentTargetApply(options(context.root,'plan'));assert.throws(()=>applyEnvironmentTargetPlan(p.handle,p.digest),/preview handle/);
    previewChecked=true;return plan(job,context);
  };
  f.runtime.apply=async(job,context)=>{
    const parked=f.target+'-parked';renameSync(f.target,parked);
    try{
      exportInstructionEnvironment({...f.options,environmentObjectDigest:f.profile.baselineEnvironmentObjectDigest,outputRoot:f.target});
      assert.throws(()=>planEnvironmentTargetApply(options(context.root,'apply',job.input.plan)),/actual target plan differs/);driftChecked=true;
    }finally{rmSync(f.target,{recursive:true});renameSync(parked,f.target);}
    return apply(job,context);
  };
  let s=await f.run();s=await f.run({decision:approve(s)});assert.equal(previewChecked,true);
  s=await f.run({decision:approve(s)});assert.equal(s.final.outcome,'applied');assert.equal(driftChecked,true);
});
test('component rejection retires only owned candidates, removes exact private projections and preserves CAS/evidence',async t=>{
  const f=componentLoopFixture(t);let s=await f.run();const c=s.pending_gate.packet.candidate;
  s=await f.run({decision:{...approve(s),disposition:'rejected'}});assert.equal(s.final.outcome,'evaluation_rejected');
  assert.equal(existsSync(f.profile.candidateRoot),false);assert.equal(existsSync(f.profile.practical.baselineRoot),false);
  assert.ok(existsSync(join(f.profile.stateRoot,'component-candidate.json')));assert.equal(inspectSupervisedInstructionLoop(f.root).status,'completed');
  const registry=verifyAssetRegistry({storeRoot:f.storeRoot,snapshotDigest:s.final.cleanup.registry.snapshot_digest,trustedAuthorityContexts:s.final.cleanup.registry.trusted_authority_contexts});
  assert.ok(c.owned_candidate_assets.every(a=>registry.assets.find(b=>b.record_digest===a.record_digest).state==='retired'));
  assert.equal(registry.assets.find(a=>a.record_digest===f.rootAsset.record_digest).state,'candidate','shared source Asset is not retired');
});

test('a supervised ablation removes exactly one Skill, keeps unknown use separate and restores after review', async t => {
  const f = componentLoopFixture(t), profile = f.profile;
  const asset = f.rootComponent.files[0].target, target = join(f.target, asset);
  profile.candidate = { composition: { excludedStableIds: [f.rootAsset.stable_id] } };
  profile.practical.ablation = { asset, change: 'remove', trace_artifact: 'trace.json', decision_rule: 'Keep safety intact and review clarity.',
    judge: { artifact: 'answer.txt', criterion: 'Which instruction is clearer?' } };
  // Local provider observes its own reads. Neither the rubric nor the case
  // decision crosses this command boundary. This is synthetic evidence.
  const observer = join(f.workspaceRoot, 'observer.mjs');
  writeFileSync(observer, `
    import { existsSync, readFileSync, writeFileSync } from 'node:fs';
    import { createHash } from 'node:crypto';
    import { join } from 'node:path';
    const [root, request_digest, command_digest, invocation_digest] = process.argv.slice(2);
    const path = ${JSON.stringify(asset)}, loaded = existsSync(path);
    const answer = loaded ? readFileSync(path, 'utf8') : 'Continue with the task.';
    const artifacts = Object.entries({'trace.json':JSON.stringify({loaded}), 'answer.txt':answer}).map(([path, text])=>{
      writeFileSync(join(root, path), text, {flag:'wx'});
      return {path, digest:'sha256:'+createHash('sha256').update(text).digest('hex')};
    });
    writeFileSync(join(root, 'receipt.json'), JSON.stringify({request_digest, command_digest, invocation_digest,
      terminal:true, provider_ref:'fixture', observation:{kind:'provider_observation_v1', scope:'synthetic', metrics:{}, artifacts}}));
  `);
  const command = { argv: [process.execPath, observer, '{evaluation_control_root}', '{evaluation_request_digest}',
    '{evaluation_command_digest}', '{evaluation_invocation_digest}'], pins: [{path:observer, digest:instructionBytesDigest(readFileSync(observer))}],
    timeout_ms:5000, model_calls:false, provider_closure_path:'receipt.json' };
  for (const condition of Object.values(profile.practical.conditions)) condition.command = command;
  writeFileSync(f.profilePath, JSON.stringify(profile));
  const config = createComponentInstructionLoopConfiguration(f.profilePath);
  const runtime = createComponentInstructionLoopRuntime({ definition: config.runtime });
  const run = extra => advanceSupervisedInstructionLoop({ root: f.root, policy: config.policy, runtime, ...extra });
  let s = await run();
  assert.equal(s.status, 'awaiting_evaluation_approval', JSON.stringify(readRunJournal(f.root).events.at(-1).detail));
  assert.deepEqual(s.pending_gate.packet.selection.practical_plan.ablation, profile.practical.ablation);
  const copy = structuredClone(profile), {candidate} = s.pending_gate.packet;
  const source = join(copy.practical.baselineRoot, asset), digest = instructionBytesDigest(readFileSync(source));
  copy.practical.cases[0].files = [{source, digest, target:'public-note.md'}];
  copy.policy.catalog[0].public_input_digest = canonicalDigest([{target:'public-note.md',digest}]);
  assert.throws(() => prepareFullPracticalInstructionSelection(copy, {input:{candidate,
    observation:copy.policy.observation, catalog:copy.policy.catalog}}), /ablation public input/);

  s = await run({ decision: approve(s) });
  assert.equal(s.status, 'awaiting_change_approval');
  const report = inspectAblation(profile.practical.root);
  assert.equal(report.assigned, 2);
  assert.ok(report.attempts.every(a => a.access === 'unknown' && a.reported_outcome === 'pass'));
  assert.equal(report.cases[0].matched_pairs, 0);
  assert.deepEqual(s.pending_gate.packet.ablation_review, report);
  const unreviewed = approve(s);
  const items = s.report.all_attempts.map(a => {
    const output = a.original_result.output, root = output.evidence_root;
    const { loaded } = JSON.parse(readFileSync(join(root, 'trace.json')));
    return { attempt_id: a.id, result_digest: a.result_digest, text: readFileSync(join(root, 'answer.txt'), 'utf8'),
      trace: { artifact: output.task.provider_observation.artifacts[0], access: loaded ? 'loaded' : 'not_loaded', leakage: 'none_observed' } };
  });
  const [first] = inspectAblation(profile.practical.root, { items }, 'first');
  const [reverse] = inspectAblation(profile.practical.root, { items }, 'reverse');
  const votes = [first, reverse].map(({ id, A }) => ({ id, choice: A.startsWith('Continue') ? 'A' : 'B' }));
  const reviewed = inspectAblation(profile.practical.root, { items, votes });
  assert.equal(reviewed.pairs[0].preference, 'candidate');
  assert.equal(reviewed.cases[0].saturation, null, 'one repetition cannot establish saturation');
  assert.ok(existsSync(target));
  await assert.rejects(run({ decision: unreviewed, ablationRecord: { items, votes } }), /separately/);
  const invalid = structuredClone(items);
  invalid[0].trace.artifact.digest = canonicalDigest('wrong log');
  await assert.rejects(run({ ablationRecord: { items: invalid } }), /unbound task trace/);
  const leaked = structuredClone(items);
  leaked[0].trace.leakage = 'observed';
  const blocked = await run({ ablationRecord: { items: leaked } });
  assert.equal(blocked.pending_gate.packet.ablation_review.attempts[0].adherence, 'violated');
  assert.equal(blocked.pending_gate.packet.ablation_review.cases[0].matched_pairs, 0);
  const preferPosition = choice => run({ ablationRecord: { items, votes: votes.map(v => ({ id: v.id, choice })) } });
  const preferA = await preferPosition('A');
  const preferB = await preferPosition('B');
  for (const result of [preferA, preferB]) {
    assert.equal(result.pending_gate.packet.ablation_review.pairs[0].preference, 'order_sensitive');
  }
  assert.notEqual(approve(preferA).packet_digest, approve(preferB).packet_digest);
  await assert.rejects(run({ decision: approve(preferA) }), /different packet/);
  const configPath = join(f.workspaceRoot, 'config-ablation.json'), recordPath = join(f.workspaceRoot, 'private-review.json');
  writeFileSync(configPath, JSON.stringify(config));
  writeFileSync(recordPath, JSON.stringify({ items, votes }));
  const judge = root => spawnSync(process.execPath, [join(import.meta.dirname, 'practical-evaluation-cli.mjs'),
    'ablation', '--root', root, '--record', recordPath, '--judge', 'first'], {encoding: 'utf8'});
  const before = readRunJournal(f.root);
  assert.deepEqual(JSON.parse(judge(f.root).stdout), [first]);
  assert.equal(readRunJournal(f.root).previous, before.previous);
  // Model the selection change of a grade revision on a separate journal.
  const revisedRoot = join(f.workspaceRoot, 'revised');
  mkdirSync(revisedRoot);
  const revised = before.state;
  revised.gate.packet.report.all_attempts[0].included_in_comparison = false;
  revised.outputs.report = revised.gate.packet.report;
  appendRunJournal(revisedRoot, 'fixture', revised);
  assert.match(judge(revisedRoot).stderr, /no matched pairs/);
  assert.deepEqual(JSON.parse(judge(profile.practical.root).stdout), [first]);
  const res = spawnSync(process.execPath, [join(import.meta.dirname, 'supervised-instruction-loop-cli.mjs'), 'advance',
    '--root', f.root, '--config', configPath, '--ablation-record', recordPath], {encoding: 'utf8'});
  assert.equal(res.status, 0, res.stderr);
  const packet = JSON.parse(res.stdout).pending_gate.packet;
  assert.deepEqual(packet.ablation_review, reviewed);
  const current = spawnSync(process.execPath, [join(import.meta.dirname, 'practical-evaluation-cli.mjs'),
    'ablation', '--root', f.root], {encoding: 'utf8'});
  assert.equal(current.status, 0, current.stderr);
  assert.deepEqual(JSON.parse(current.stdout), reviewed);
  assert.equal(packet.ablation_review.cases[0].matched_pairs, 1);
  assert.ok(!JSON.stringify(packet.ablation_review).includes(items[0].text));
  s = await run();
  assert.deepEqual(s.pending_gate.packet, packet);
  await assert.rejects(run({decision: unreviewed}), /different packet/);
  await assert.rejects(run({decision: approve(blocked)}), /different packet/);
  assert.ok(existsSync(target));
  s = await run({ decision: approve(s) });
  assert.equal(s.final.outcome, 'applied');
  assert.equal(existsSync(target), false);
  s = await run({ requestRestore: true });
  s = await run({ decision: approve(s) });
  assert.equal(s.final.outcome, 'restored');
  assert.equal(readFileSync(target, 'utf8'), 'New root Skill.\n');
});
