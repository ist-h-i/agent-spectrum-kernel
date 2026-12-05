import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,rmSync,writeFileSync,readFileSync,mkdirSync,chmodSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {canonicalDigest} from './content-addressed-store.mjs';
import {instructionBytesDigest as hash} from './instruction-environment.mjs';
import {advancePracticalEvaluation,inspectPracticalEvaluation} from './practical-evaluation-runner.mjs';
import {createPracticalEvaluationCommandRuntime} from './instruction-loop-command-runtime.mjs';
const context={cli_version:'fixture-v1',model:null,reasoning:null,platform:'synthetic',global_context_ref:null};
function fixture(t){
  const dir=realpathSync(mkdtempSync(join(tmpdir(),'ask-practical-eval-')));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const plan={kind:'practical_evaluation_plan_v1',id:'fixture',goal:'Reduce rework while preserving task quality.',runtime_digest:canonicalDigest('fixture'),evidence_kind:'synthetic',
    conditions:['baseline','candidate'].map(id=>({id,context})),cases:[{id:'local',task_ref:'local-task',input_ref:'fixed-input',success_criteria_ref:'public-check-v1',public_input_digest:canonicalDigest('input')}],
    repetitions:1,recovery:{max_extra_trials:4,max_retries_per_row:2,allow_exclusion:true,allow_reference:true,required_dimensions:['execution','duration']},
    global_context:{ask_presence:'unknown',change_status:'unknown'}};
  const calls=[],receipts=new Map(),runtime={digest:plan.runtime_digest,retrySupported:true,inspect:async j=>receipts.get(canonicalDigest(j))??null};
  runtime.trial=async job=>{calls.push(job);const result={request_digest:canonicalDigest(job),status:'completed',output:{ready_for_next_root:true,cli_seconds:1,
    notes:{outcome:'pass',evidence_refs:['synthetic-check'],metrics:{duration_ms:1000}}}};receipts.set(canonicalDigest(job),result);return result;};
  const run=extra=>advancePracticalEvaluation({root:join(dir,'run'),plan,runtime,...extra});
  return {dir,root:join(dir,'run'),plan,runtime,calls,receipts,run};
}
const approve=s=>({disposition:'approved',packet_digest:canonicalDigest(s.pending_gate),reason:'Synthetic human case approval only.'});
const choice=(packet,action='use',retry_scope=null)=>({packet_digest:canonicalDigest(packet),action,retry_scope,
  reason:'Use the useful evidence and repair only the stated irregularity.',selection_basis:retry_scope==='case'?'fair_comparison':action==='retry'?'execution_failure':'practical_reference',
  used_dimensions:packet.available_dimensions,comparison_limits:['Original failures and any replacement selection remain visible; no formal causal claim.']});
test('automatic recovery receives the current case decision separately from earlier authoring context',async t=>{
 const f=fixture(t),jobs=[];
 f.plan.goal='Prepare a candidate only; do not start Eval yet. Previous run shared a CPU load.';
 f.plan.recovery.required_dimensions.push('quality');
 const trial=f.runtime.trial;
 f.runtime.trial=async job=>{const r=await trial(job);r.output.quality_observation_issue='closed grader has no valid judgment';return r;};
 const {buildPracticalEvaluationAssessmentPrompt}=await import('./practical-evaluation-assessor.mjs');
 f.runtime.assess=async job=>{jobs.push(structuredClone(job));return {request_digest:canonicalDigest(job),status:'completed',output:choice(job.input.packet,'reference')};};
 const pending=await f.run();assert.equal(jobs.length,0);
 const decision={...approve(pending),reason:'Now approve these cases. A higher score may justify reasonable resource increases. '+ 'Retain the full qualification. '.repeat(400)};
 const end=await f.run({decision});assert.equal(end.status,'completed');assert.equal(f.calls.length,2);assert.equal(end.report.extra_trials,0);
 assert.equal(jobs.length,2);
 for(const job of jobs){
  assert.deepEqual(job.input.evaluation_decision,decision,'current approved reason must not be lost behind the old plan goal');
  assert.equal(job.input.goal,f.plan.goal,'retain original plan context in the immutable job');
  const prompt=buildPracticalEvaluationAssessmentPrompt(job),payload=JSON.parse(prompt.slice(prompt.lastIndexOf('\n')+1));
  assert.deepEqual(payload.evaluation_decision,decision);
  assert.equal(payload.improvement_context,f.plan.goal);assert.equal(payload.goal,undefined);
  assert.equal(payload.packet_digest,canonicalDigest(job.input.packet));
  const current=payload.current_context;assert.equal(current.stage,'evaluation_recovery');assert.equal(current.case_execution_approved,true);assert.equal(current.application_authorized,false);
  assert.equal(current.evaluation_decision_digest,canonicalDigest(decision));assert.equal(current.plan_digest,canonicalDigest(f.plan));
  assert.equal(current.extra_trial_budget.remaining,4);assert.equal(current.assessment_packet_budget.reserved_including_current,jobs.indexOf(job)+1);
  assert.equal(current.assessment_packet_budget.physical_model_calls,'Unknown');
  const forged=structuredClone(job);forged.input.current_context.evaluation_decision_digest=canonicalDigest('old approval');assert.throws(()=>buildPracticalEvaluationAssessmentPrompt(forged),/approval mismatch/);
  const old=structuredClone(job);delete old.input.current_context;assert.doesNotThrow(()=>buildPracticalEvaluationAssessmentPrompt(old));
  assert.match(prompt,/previous-run observations are not facts about the current attempt/);
  assert.match(prompt,/does not grant execution or application authority/);
 }
});
for(const scope of ['trial','case'])test(`AI ${scope} retry uses fresh attempts, keeps every original result and records selection`,async t=>{
  const f=fixture(t),trial=f.runtime.trial;
  f.runtime.trial=async job=>{if(job.input.row.condition==='candidate'&&job.input.attempt===1){f.calls.push(job);const result={request_digest:canonicalDigest(job),status:'failed',output:{ready_for_next_root:true,cli_seconds:0.1}};f.receipts.set(canonicalDigest(job),result);return result;}return trial(job);};
  f.runtime.assess=async job=>({request_digest:canonicalDigest(job),status:'completed',output:choice(job.input.packet,'retry',scope)});
  const pending=await f.run();assert.equal(pending.status,'awaiting_evaluation_approval');assert.equal(f.calls.length,0);
  const end=await f.run({decision:approve(pending)});assert.equal(end.status,'completed');
  assert.equal(f.calls.length,scope==='trial'?3:4);assert.equal(end.report.extra_trials,scope==='trial'?1:2);
  assert.equal(new Set(f.calls.map(j=>j.key)).size,f.calls.length);
  assert.equal(end.report.all_attempts.filter(a=>a.included_in_comparison).length,2);
  assert.equal(end.report.all_attempts.find(a=>a.original_result.status==='failed').included_in_comparison,false);
  assert.equal(end.report.recovery_decisions[0].assessment.retry_scope,scope);
  assert.equal(end.report.pragmatic.summaries.length,2);assert.equal(end.report.formal_admission_implied,false);
  assert.ok(end.report.resources_all_attempts.duration_ms.known_total>2000);
  assert.equal(end.report.assessment_overhead.complete_cost,null);assert.equal(end.report.assessment_attempts.length,1);
  const count=f.calls.length;await f.run();assert.equal(f.calls.length,count);
});
test('partial usage remains null while AI uses known time/outcomes and proceeds without a perfect dataset',async t=>{
  const f=fixture(t);f.plan.recovery.required_dimensions.push('usage');
  f.runtime.assess=async job=>({request_digest:canonicalDigest(job),status:'completed',output:choice(job.input.packet)});
  const s=await f.run(),end=await f.run({decision:approve(s)});
  assert.equal(end.status,'completed');assert.equal(f.calls.length,2);assert.equal(end.report.recovery_decisions.length,2);
  assert.ok(end.report.pragmatic.summaries.every(s=>s.metrics.input_tokens.observed_count===0&&s.metrics.input_tokens.unknown_count===1));
  assert.ok(end.report.pragmatic.summaries.every(s=>s.metrics.duration_ms.known_values[0]===1000));
});
test('practical report retains typed per-attempt source quality and separates partially known grader usage',async t=>{
 const f=fixture(t),original=f.runtime.trial,summary={kind:'fixed_point_reference_summary_v1',exact_lower:'1',exact_upper:'2',scale_maximum:'10',mandatory_compliance:null,
  observation_completeness_reported:false,runtime_acceptance_verified:null,critical_status:'undetermined',partial_items:1,undetermined_items:1,formal_admission:false,evidence_truth_checked:false,capture_complete:false};
 f.runtime.trial=async job=>{const r=await original(job);r.output.quality_observation={kind:'practical_quality_observation_v1',scope:'source_reference',outcome:'unknown',evidence_refs:[{path:'judgment.json',digest:canonicalDigest('judgment')}],fixed_reference:summary};
  r.output.grading_execution_state='completed';r.output.grade={exit_code:0,duration_ms:20,provider_observation:{artifacts:r.output.quality_observation.evidence_refs,metrics:{input_tokens:job.input.row.condition==='baseline'?7:null,output_tokens:2,cached_tokens:null}}};return r;};
 const s=await f.run(),end=await f.run({decision:approve(s)});assert.equal(end.report.all_attempts.length,2);
 assert.equal(end.report.all_attempts[0].quality_observation.fixed_reference.exact_lower,'1');
 assert.deepEqual(end.report.grading_overhead.resources.input_tokens,{known_total:7,observed_count:1,unknown_count:1});
 assert.equal(end.report.grading_overhead.resources.cached_tokens.known_total,null);assert.equal(end.report.grading_overhead.remote_cost,null);
 assert.equal(end.report.resources_all_attempts.input_tokens.known_total,null,'grading input is not task input');
 const {summarizeInstructionLoopEvaluation}=await import('./instruction-loop-feedback.mjs'),projection=summarizeInstructionLoopEvaluation(end.report);
 assert.equal(projection.cases[0].conditions[0].fixed_reference.exact_upper,'2');assert.equal(projection.raw_logs_included,false);
});
test('valid partial source quality is available evidence without forcing a task retry for runtime Unknown',async t=>{
 const f=fixture(t),original=f.runtime.trial;f.plan.recovery.required_dimensions.push('quality');
 f.runtime.trial=async job=>{const r=await original(job),refs=[{path:'judgment.json',digest:canonicalDigest('judgment')}];
  r.output.notes.outcome='unknown';r.output.quality_observation={kind:'practical_quality_observation_v1',scope:'source_reference',outcome:'unknown',evidence_refs:refs,fixed_reference:null};
  r.output.grade={exit_code:0,provider_observation:{artifacts:refs}};return r;};
 f.runtime.assess=async()=>{throw Error('usable scoped evidence is not missing quality');};
 const s=await f.run(),end=await f.run({decision:approve(s)});assert.equal(end.status,'completed');assert.equal(f.calls.length,2);assert.equal(end.report.recovery_decisions.length,0);
});
test('AI can reference a closed grading-only incident without rerunning an expensive task',async t=>{
 const f=fixture(t),original=f.runtime.trial;f.runtime.trial=async job=>{const r=await original(job);r.output.quality_observation_issue='invalid optional grading reference';return r;};
 f.runtime.assess=async job=>{assert.ok(job.input.packet.issues.includes('grading_quality_unusable'));assert.ok(!job.input.packet.available_dimensions.includes('quality'));return {request_digest:canonicalDigest(job),status:'completed',output:choice(job.input.packet,'reference')};};
 const s=await f.run(),end=await f.run({decision:approve(s)});assert.equal(end.status,'completed');assert.equal(f.calls.length,2);assert.equal(end.report.extra_trials,0);
 assert.ok(end.report.all_attempts.every(a=>a.observation.outcome==='unknown'));assert.equal(end.report.recovery_decisions.length,2);
});
test('an empty Unknown quality envelope is missing evidence, not usable partial quality',async t=>{
 const f=fixture(t),original=f.runtime.trial;f.plan.recovery.required_dimensions.push('quality');
 f.runtime.trial=async job=>{const r=await original(job);r.output.notes.outcome='unknown';r.output.quality_observation={kind:'practical_quality_observation_v1',scope:'source_reference',outcome:'unknown',evidence_refs:[],fixed_reference:null};r.output.grade={exit_code:0,provider_observation:{artifacts:[]}};return r;};
 f.runtime.assess=async job=>{assert.ok(job.input.packet.missing_dimensions.includes('quality'));return {request_digest:canonicalDigest(job),status:'completed',output:choice(job.input.packet,'reference')};};
 const s=await f.run(),end=await f.run({decision:approve(s)});assert.equal(end.report.recovery_decisions.length,2);assert.equal(f.calls.length,2);
});
test('uncertain processes cannot be retried or followed by another root; AI can finish a useful partial report',async t=>{
  const f=fixture(t);f.runtime.trial=async job=>{f.calls.push(job);return {status:'running'};};
  const start=await f.run();let state=await f.run({decision:approve(start)});
  assert.equal(state.status,'awaiting_ai_recovery');assert.equal(state.pending_gate,null);
  const packet=state.pending_recovery;assert.equal(packet.retry_available,false);
  await assert.rejects(f.run({assessment:choice(packet,'retry','trial')}),/unavailable/);
  state=await f.run({assessment:choice(packet,'reference')});assert.equal(state.status,'completed');assert.equal(f.calls.length,1);
  assert.equal(state.report.execution_suspended,true);assert.equal(state.report.all_attempts.length,1);
  assert.ok(state.report.pragmatic.blocks[0].trials.every(t=>t.outcome==='unknown'));
});
test('loss of a worker response resumes by inspection, not by replay',async t=>{
  const f=fixture(t),trial=f.runtime.trial;f.runtime.trial=async job=>{await trial(job);throw new Error('synthetic response loss');};
  const s=await f.run(),end=await f.run({decision:approve(s)});assert.equal(end.status,'completed');assert.equal(f.calls.length,2);
  assert.equal(end.report.all_attempts.length,2);assert.ok(end.report.all_attempts.every(a=>a.original_result.status==='completed'));
  assert.ok(end.report.all_attempts.every(a=>a.result_observation_history.some(r=>r.status==='unknown')));
});
test('new terminal evidence refreshes the AI packet before a stale recovery choice can be consumed',async t=>{
  const f=fixture(t);f.runtime.trial=async job=>{f.calls.push(job);return {status:'running'};};
  const start=await f.run(),pending=await f.run({decision:approve(start)}),oldPacket=pending.pending_recovery;
  const job=f.calls[0];f.receipts.set(canonicalDigest(job),{request_digest:canonicalDigest(job),status:'failed',output:{ready_for_next_root:true,cli_seconds:2}});
  await assert.rejects(f.run({assessment:choice(oldPacket,'reference')}),/different packet/);
  const refreshed=inspectPracticalEvaluation(f.root);assert.equal(refreshed.pending_recovery.process_closed,true);
  assert.notEqual(refreshed.pending_recovery_digest,canonicalDigest(oldPacket));assert.equal(f.calls.length,1);
});
test('an invalid automatic AI judgment is recorded and can be corrected by the host AI without a human gate or replay',async t=>{
  const f=fixture(t);f.plan.recovery.required_dimensions.push('usage');
  f.runtime.assess=async job=>({request_digest:canonicalDigest(job),status:'completed',output:{...choice(job.input.packet),used_dimensions:['usage']}});
  const start=await f.run();let state=await f.run({decision:approve(start)});
  assert.equal(state.status,'awaiting_ai_recovery');assert.equal(state.pending_gate,null);
  assert.equal(state.assessment_rejections.length,1);assert.equal(state.recovery_decisions.length,0);
  while(state.status==='awaiting_ai_recovery')state=await f.run({assessment:choice(state.pending_recovery)});
  assert.equal(state.status,'completed');assert.equal(f.calls.length,2);assert.equal(state.report.rejected_assessments.length,2);
  assert.equal(state.report.recovery_decisions.length,2);
});
test('exclusion does not erase failures, retry budgets cannot be increased after approval, and low scores do not trigger retries',async t=>{
  const f=fixture(t),trial=f.runtime.trial;f.plan.recovery.max_extra_trials=0;
  f.runtime.trial=async job=>{const r=await trial(job);if(job.input.row.condition==='candidate'){r.status='failed';f.receipts.set(canonicalDigest(job),r);}return r;};
  f.runtime.assess=async job=>{assert.equal(job.input.packet.retry_available,false);return {request_digest:canonicalDigest(job),status:'completed',output:choice(job.input.packet,'exclude')};};
  const s=await f.run(),end=await f.run({decision:approve(s)});assert.equal(end.report.all_attempts.length,2);
  assert.equal(end.report.all_attempts.filter(a=>a.included_in_comparison).length,1);
  f.plan.recovery.max_extra_trials=1;await assert.rejects(f.run(),/change approved plan/);
  const g=fixture(t),good=g.runtime.trial;g.runtime.trial=async job=>{const r=await good(job);r.output.notes.outcome='fail';return r;};
  g.runtime.assess=async()=>{throw new Error('valid quality failures are observations, not automatic retry reasons');};
  const a=await g.run(),b=await g.run({decision:approve(a)});assert.equal(b.report.recovery_decisions.length,0);
  assert.ok(b.report.pragmatic.summaries.every(s=>s.reported_outcome_counts.fail===1));
});
test('real local public checks use isolated fresh workspaces and durable process receipts without a private grader',async t=>{
  const f=fixture(t),source=join(f.dir,'check.mjs');writeFileSync(source,'console.log("public criterion checked");\n');
  const files=[{source,target:'check.mjs',digest:hash(readFileSync(source))}];
  f.plan.cases[0].public_input_digest=canonicalDigest(files.map(({target,digest})=>({target,digest})));
  const command={argv:[process.execPath,'check.mjs'],pins:[{path:source,digest:hash(readFileSync(source))}],model_calls:false,timeout_ms:5000};
  const settings=join(f.dir,'settings.json');writeFileSync(settings,JSON.stringify({cases:{local:{files}},conditions:{baseline:{command,command_role:'check'},candidate:{command,command_role:'check'}}}));
  const worker=resolve(import.meta.dirname,'practical-evaluation-worker.mjs'),pin={path:settings,digest:hash(readFileSync(settings))};
  const definition={commands:{trial:{argv:[process.execPath,worker,settings,pin.digest,'execute'],inspect_argv:[process.execPath,worker,settings,pin.digest,'inspect'],
    pins:[pin,{path:worker,digest:hash(readFileSync(worker))}],model_calls:false}}};
  const runtime=createPracticalEvaluationCommandRuntime({definition});f.plan.runtime_digest=runtime.digest;
  const run=extra=>advancePracticalEvaluation({root:f.root,plan:f.plan,runtime,...extra});
  const s=await run(),end=await run({decision:approve(s)});
  assert.equal(end.status,'completed');assert.equal(end.report.all_attempts.length,2);
  assert.ok(end.report.all_attempts.every(a=>a.original_result.output.ready_for_next_root&&a.observation.outcome==='pass'));
  assert.ok(end.report.all_attempts.every(a=>a.original_result.output.task.closure_scope.includes('local_owned_process_group')));
  assert.equal(inspectPracticalEvaluation(f.root).report.all_attempts.length,2);
});
test('legal delimiter-like labels cannot alias another trial or its recovery decision',async t=>{
  const f=fixture(t);f.plan.cases=['a','a-r1-b'].map(id=>({...f.plan.cases[0],id}));
  f.plan.conditions=['b-r1-c','c'].map(id=>({id,context}));
  const s=await f.run(),end=await f.run({decision:approve(s)});
  assert.equal(end.report.all_attempts.length,4);assert.equal(new Set(end.report.all_attempts.map(a=>a.id)).size,4);
});
test('a public check exit 1 is a completed quality failure, not an execution retry trigger',async t=>{
  const f=fixture(t),source=join(f.dir,'failing-check.mjs');writeFileSync(source,'console.log("criterion unmet");process.exit(1);\n');
  const {executePracticalEvaluationWorker}=await import('./practical-evaluation-worker.mjs');
  const {mkdirSync}=await import('node:fs');const dir=join(f.dir,'direct');mkdirSync(dir);
  const files=[{source,target:'check.mjs',digest:hash(readFileSync(source))}];
  const job={kind:'trial',key:'quality-fail',input:{row:{case_id:'local',condition:'baseline',public_input_digest:canonicalDigest(files.map(({target,digest})=>({target,digest})))}}};
  const command={argv:[process.execPath,'check.mjs'],pins:[{path:source,digest:hash(readFileSync(source))}],timeout_ms:5000,model_calls:false};
  const result=await executePracticalEvaluationWorker({cases:{local:{files}},conditions:{baseline:{command,command_role:'check'}}},job,join(dir,'result.json'));
  assert.equal(result.status,'completed');assert.equal(result.output.notes.outcome,'fail');assert.equal(result.output.ready_for_next_root,true);
});
test('post-trial instruction additions and mode changes become explicit recovery evidence',async t=>{
  const f=fixture(t),source=join(f.dir,'change-context.mjs'),rules=join(f.dir,'rules.md');
  writeFileSync(source,'import {chmodSync,writeFileSync} from "node:fs";chmodSync("AGENTS.md",0o400);writeFileSync("CLAUDE.md","New local instruction");\n');
  writeFileSync(rules,'Fixed local instruction\n',{mode:0o600});
  const {executePracticalEvaluationWorker}=await import('./practical-evaluation-worker.mjs'),{mkdirSync,lstatSync}=await import('node:fs');
  const directory=join(f.dir,'context-attempt');mkdirSync(directory);
  const files=[{source,target:'task.mjs',digest:hash(readFileSync(source))}],job={kind:'trial',key:'context-change',input:{row:{case_id:'local',condition:'baseline',public_input_digest:canonicalDigest(files.map(({target,digest})=>({target,digest})))}}};
  const command={argv:[process.execPath,'task.mjs'],pins:[{path:source,digest:hash(readFileSync(source))}],timeout_ms:5000,model_calls:false};
  const result=await executePracticalEvaluationWorker({cases:{local:{files}},conditions:{baseline:{command,files:[{source:rules,target:'AGENTS.md',digest:hash(readFileSync(rules)),mode:0o600}]}}},job,join(directory,'result.json'));
  assert.equal(result.output.context_integrity,'changed');assert.ok(result.output.context_integrity_scope.includes('ambient/global inputs excluded'));
  assert.equal(lstatSync(rules).mode&0o777,0o600);assert.equal(readFileSync(rules,'utf8'),'Fixed local instruction\n');
});
test('a failed model-labelled fixture needs an actual provider closure receipt before retry is safe',async t=>{
  const f=fixture(t),source=join(f.dir,'provider-fixture.mjs');
  writeFileSync(source,'import {writeFileSync} from "node:fs";if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({request_digest:process.argv[3],command_digest:process.argv[4],invocation_digest:process.argv[5],terminal:true,provider_ref:"synthetic-provider-ended"}));process.exit(2);\n');
  const {executePracticalEvaluationWorker}=await import('./practical-evaluation-worker.mjs'),{mkdirSync}=await import('node:fs');
  const previous=process.env.ASK_LOOP_MODEL_CALLS_AUTHORIZED;process.env.ASK_LOOP_MODEL_CALLS_AUTHORIZED='1';
  try{
    const files=[{source,target:'provider.mjs',digest:hash(readFileSync(source))}];
    for(const receipt of [false,true]){
      const directory=join(f.dir,receipt?'known-provider':'unknown-provider');mkdirSync(directory);
      const job={kind:'trial',key:'provider-'+receipt,input:{row:{case_id:'local',condition:'baseline',public_input_digest:canonicalDigest(files.map(({target,digest})=>({target,digest})))}}};
      const command={argv:[process.execPath,'provider.mjs',...(receipt?['{evaluation_control_root}/provider.json','{evaluation_request_digest}','{evaluation_command_digest}','{evaluation_invocation_digest}']:[])],
        pins:[{path:source,digest:hash(readFileSync(source))}],timeout_ms:5000,model_calls:true,...(receipt?{provider_closure_path:'provider.json'}:{})};
      const result=await executePracticalEvaluationWorker({cases:{local:{files}},conditions:{baseline:{command}}},job,join(directory,'result.json'));
      assert.equal(result.status,'failed');assert.equal(result.output.task.process_group_closed,true);
      assert.equal(result.output.ready_for_next_root,receipt);assert.equal(result.output.task.provider_terminal_confirmed,receipt);
    }
  }finally{if(previous===undefined)delete process.env.ASK_LOOP_MODEL_CALLS_AUTHORIZED;else process.env.ASK_LOOP_MODEL_CALLS_AUTHORIZED=previous;}
});
test('a task provider receipt cannot be reused by an identical grader invocation',t=>{
  const f=fixture(t),source=join(f.dir,'two-phases.mjs');
  writeFileSync(source,'import {existsSync,readFileSync,writeFileSync} from "node:fs";const n=existsSync("counter")?Number(readFileSync("counter")):0;writeFileSync("counter",String(n+1));if(n===0)writeFileSync(process.argv[2],JSON.stringify({request_digest:process.argv[3],command_digest:process.argv[4],invocation_digest:process.argv[5],terminal:true,provider_ref:"synthetic-task-complete"}));process.exit(n===0?0:2);\n');
  const worker=resolve(import.meta.dirname,'practical-evaluation-worker.mjs');
  for(const scoped of [false,true]){
    const directory=join(f.dir,scoped?'scoped':'reused');mkdirSync(directory);
    const providerPath=scoped?'provider-{evaluation_command_role}.json':'provider.json';
    const files=[{source,target:'provider.mjs',digest:hash(readFileSync(source))}];
    const job={kind:'trial',key:'phase-'+scoped,input:{row:{case_id:'local',condition:'baseline',public_input_digest:canonicalDigest(files.map(({target,digest})=>({target,digest})))}}};
    const command={argv:[process.execPath,'provider.mjs','{evaluation_control_root}/'+providerPath,'{evaluation_request_digest}','{evaluation_command_digest}','{evaluation_invocation_digest}'],
      pins:[{path:source,digest:hash(readFileSync(source))}],timeout_ms:5000,model_calls:true,provider_closure_path:providerPath};
    const settings=join(directory,'settings.json'),request=join(directory,'request.json'),result=join(directory,'result.json');
    writeFileSync(settings,JSON.stringify({cases:{local:{files,grader:command}},conditions:{baseline:{command}}}));writeFileSync(request,JSON.stringify(job));
    const invoked=spawnSync(process.execPath,[worker,settings,hash(readFileSync(settings)),'execute',request,result],{env:{...process.env,ASK_LOOP_MODEL_CALLS_AUTHORIZED:'1'},encoding:'utf8'});
    const saved=JSON.parse(readFileSync(result));
    if(scoped){assert.equal(invoked.status,0);assert.equal(saved.output.grade.provider_terminal_confirmed,false);assert.equal(saved.output.ready_for_next_root,false);
      assert.equal(readFileSync(join(directory,'workspace/counter'),'utf8'),'2');}
    else{assert.equal(invoked.status,1);assert.equal(saved.output.grade,null);assert.equal(saved.output.grading_execution_state,'not_started');
      assert.equal(saved.output.ready_for_next_root,true);assert.match(saved.output.reason,/fresh for each command invocation/);
      assert.equal(readFileSync(join(directory,'workspace/counter'),'utf8'),'1');}
    const oldReceipt=JSON.parse(readFileSync(join(directory,scoped?'provider-task.json':'provider.json')));
    assert.equal(oldReceipt.invocation_digest,canonicalDigest({request_digest:canonicalDigest(job),command_digest:canonicalDigest(command),role:'task'}));
  }
});
test('unreadable observation directories do not erase a known process completion',async t=>{
  const f=fixture(t),source=join(f.dir,'restricted-dir.mjs');writeFileSync(source,'import {mkdirSync,chmodSync} from "node:fs";mkdirSync("restricted");chmodSync("restricted",0);\n');
  const {executePracticalEvaluationWorker}=await import('./practical-evaluation-worker.mjs'),directory=join(f.dir,'restricted-attempt');mkdirSync(directory);
  const files=[{source,target:'task.mjs',digest:hash(readFileSync(source))}],job={kind:'trial',key:'collector',input:{row:{case_id:'local',condition:'baseline',public_input_digest:canonicalDigest(files.map(({target,digest})=>({target,digest})))}}};
  const command={argv:[process.execPath,'task.mjs'],pins:[{path:source,digest:hash(readFileSync(source))}],timeout_ms:5000,model_calls:false};
  try{
    const saved=await executePracticalEvaluationWorker({cases:{local:{files}},conditions:{baseline:{command}}},job,join(directory,'result.json'));
    assert.equal(saved.status,'completed');assert.equal(saved.output.ready_for_next_root,true);
    if(process.getuid?.()!==0)assert.equal(saved.output.context_integrity,'unverified');
  }finally{chmodSync(join(directory,'workspace/restricted'),0o700);}
});
test('task changes to a pinned workspace grader cannot produce a quality result',t=>{
  const f=fixture(t),source=join(f.dir,'edit-grader.mjs'),grader=join(f.dir,'criterion.mjs');
  writeFileSync(source,'import {writeFileSync} from "node:fs";writeFileSync("criterion.mjs","process.exit(0);\\n");\n');
  writeFileSync(grader,'process.exit(1);\n');
  const directory=join(f.dir,'grader-drift');mkdirSync(directory);
  const files=[{source,target:'task.mjs',digest:hash(readFileSync(source))},{source:grader,target:'criterion.mjs',digest:hash(readFileSync(grader))}];
  const job={kind:'trial',key:'grader-drift',input:{row:{case_id:'local',condition:'baseline',public_input_digest:canonicalDigest(files.map(({target,digest})=>({target,digest})))}}};
  const command={argv:[process.execPath,'task.mjs'],pins:[{path:source,digest:hash(readFileSync(source))}],timeout_ms:5000,model_calls:false};
  const settings=join(directory,'settings.json'),request=join(directory,'request.json'),result=join(directory,'result.json');
  writeFileSync(settings,JSON.stringify({cases:{local:{files,grader:{...command,argv:[process.execPath,'criterion.mjs'],pins:[{path:grader,digest:hash(readFileSync(grader))}]}}},conditions:{baseline:{command}}}));
  writeFileSync(request,JSON.stringify(job));
  const worker=resolve(import.meta.dirname,'practical-evaluation-worker.mjs');
  const invoked=spawnSync(process.execPath,[worker,settings,hash(readFileSync(settings)),'execute',request,result],{encoding:'utf8'});
  assert.equal(invoked.status,1);const saved=JSON.parse(readFileSync(result));
  assert.match(saved.output.reason,/workspace command pin drift/);assert.equal(saved.output.notes.outcome,'unknown');
  assert.equal(saved.output.task.exit_code,0);assert.equal(saved.output.ready_for_next_root,true);assert.equal(saved.output.grading_execution_state,'not_started');
  assert.equal(readFileSync(grader,'utf8'),'process.exit(1);\n');
});

test('queued peer retries reserve the remaining budget while partial evidence can continue',async t=>{
 const f=fixture(t),trial=f.runtime.trial,seen=[];f.plan.recovery.max_extra_trials=2;
 f.runtime.trial=async job=>{
  if(job.input.row.condition==='candidate'&&job.input.attempt===1||job.input.row.condition==='baseline'&&job.input.attempt===2){
   f.calls.push(job);const r={request_digest:canonicalDigest(job),status:'failed',output:{ready_for_next_root:true,cli_seconds:0.1}};
   f.receipts.set(canonicalDigest(job),r);return r;
  }return trial(job);
 };
 f.runtime.assess=async job=>{seen.push(structuredClone(job));const p=job.input.packet;
  return {request_digest:canonicalDigest(job),status:'completed',output:choice(p,seen.length===1?'retry':p.retry_available?'retry':'reference',seen.length===1?'case':p.retry_available?'trial':null)};};
 const s=await f.run(),end=await f.run({decision:approve(s)});
 assert.equal(end.status,'completed');assert.equal(end.report.extra_trials,2);assert.equal(f.calls.length,4);
 assert.deepEqual(seen[1].input.current_context.extra_trial_budget,{maximum:2,used:1,reserved:1,remaining:0});
 assert.equal(seen[1].input.current_context.row_retry_budget.remaining,1);
 assert.equal(seen[1].input.packet.remaining_retry_budget,0);assert.equal(seen[1].input.packet.retry_available,false);
 assert.equal(end.report.all_attempts.length,4);assert.equal(end.report.recovery_decisions[1].assessment.action,'reference');
});
test('a fresh case retry replaces its queued peer reservation within the approved cap',async t=>{
 const f=fixture(t),trial=f.runtime.trial,seen=[];f.plan.recovery.max_extra_trials=3;
 f.runtime.trial=async job=>{
  if(job.input.row.condition==='candidate'&&job.input.attempt===1||job.input.row.condition==='baseline'&&job.input.attempt===2){
   f.calls.push(job);const r={request_digest:canonicalDigest(job),status:'failed',output:{ready_for_next_root:true,cli_seconds:0.1}};
   f.receipts.set(canonicalDigest(job),r);return r;
  }return trial(job);
 };
 f.runtime.assess=async job=>{seen.push(structuredClone(job));return {request_digest:canonicalDigest(job),status:'completed',output:choice(job.input.packet,'retry','case')};};
 const s=await f.run(),end=await f.run({decision:approve(s)});
 assert.equal(end.status,'completed');assert.equal(end.report.extra_trials,3);assert.equal(f.calls.length,5);
 assert.deepEqual(seen[1].input.current_context.extra_trial_budget,{maximum:3,used:1,reserved:1,remaining:1});
 assert.deepEqual(f.calls.map(j=>[j.input.row.condition,j.input.attempt]),[['baseline',1],['candidate',1],['baseline',2],['baseline',3],['candidate',2]]);
 assert.equal(end.report.all_attempts.filter(a=>a.included_in_comparison).length,2);
});

test('unconfirmed grading details remain Unknown and continue all approved rows without Task retries',async t=>{
 const {unconfirmedPracticalGradingDiagnostics,validatePracticalQualityObservation}=await import('./practical-quality-observation.mjs');
 const {buildInstructionRecoveryPacket}=await import('./instruction-evaluation-recovery.mjs');
 const f=fixture(t),original=f.runtime.trial,ref={path:'private-grade.json',digest:canonicalDigest('saved primary and unresolved verifier')};
 const diagnostics=unconfirmedPracticalGradingDiagnostics({rows:[{criterion_id:'PRIVATE-C06',reported_status:'private-reported-state'}],evidence_refs:[ref],issue_codes:['invalid_primary_contract']});
 const quality={kind:'practical_quality_observation_v1',scope:'source_reference',outcome:'unknown',fixed_reference:null,evidence_refs:[ref],grading_diagnostics:diagnostics};
 validatePracticalQualityObservation(quality,[ref]);f.plan.recovery.required_dimensions.push('quality');
 f.runtime.trial=async job=>{const r=await original(job);r.output.quality_observation=structuredClone(quality);r.output.grading_execution_state='completed';r.output.grade={exit_code:0,duration_ms:25,provider_observation:{artifacts:[ref],metrics:{input_tokens:7,output_tokens:3,cached_tokens:null}}};return r;};
 f.runtime.assess=async()=>{throw Error('bound partial evidence does not require another call or retry');};
 const pending=await f.run(),end=await f.run({decision:approve(pending)});assert.equal(end.status,'completed');assert.equal(f.calls.length,2);assert.equal(end.report.extra_trials,0);assert.equal(end.report.recovery_decisions.length,0);
 for(const a of end.report.all_attempts){assert.equal(a.observation.outcome,'unknown');assert.equal(a.quality_observation.fixed_reference,null);assert.deepEqual(a.quality_observation.grading_diagnostics,diagnostics);}
 assert.equal(end.report.grading_overhead.resources.input_tokens.known_total,14);
 const packet=buildInstructionRecoveryPacket({policy:f.plan.recovery,job:f.calls[0],result:end.report.all_attempts[0].original_result,logicalRow:f.calls[0].input.row,retriesUsed:0,extraTrialsUsed:0,retrySupported:true});
 assert.deepEqual(packet.observations.scoped_quality.grading_diagnostics,diagnostics);assert.equal(packet.observations.quality_certified,false);assert.equal(packet.retry_available,false);
 const {summarizeInstructionLoopEvaluation,validateInstructionEvaluationSummary}=await import('./instruction-loop-feedback.mjs'),summary=summarizeInstructionLoopEvaluation(end.report);
 const serialized=JSON.stringify(summary);for(const secret of ['PRIVATE-C06','private-reported-state','private-grade.json','invalid_primary_contract'])assert.equal(serialized.includes(secret),false,'private grading body stays outside authoring input');
 const incident=summary.cases[0].conditions[0].grading_diagnostics_summary;assert.equal(incident.observation_count,1);assert.equal(incident.unreviewed_count,1);assert.equal(incident.issue_count,1);assert.deepEqual(incident.evidence_digests,[ref.digest]);assert.equal(summary.cases[0].conditions[0].outcome,'unknown');
 const forged=structuredClone(summary);forged.cases[0].conditions[0].grading_diagnostics_summary.private_criterion='secret';assert.throws(()=>validateInstructionEvaluationSummary(forged,summary.report_digest));
});
test('malformed partial details cannot supply scores, passes, confirmed reviews or unbound evidence',async()=>{
 const {unconfirmedPracticalGradingDiagnostics,validatePracticalQualityObservation}=await import('./practical-quality-observation.mjs'),ref={path:'grade.json',digest:canonicalDigest('grade')};
 const q={kind:'practical_quality_observation_v1',scope:'source_reference',outcome:'unknown',fixed_reference:null,evidence_refs:[ref],grading_diagnostics:unconfirmedPracticalGradingDiagnostics({rows:[{criterion_id:'C06',reported_status:'undetermined'}],evidence_refs:[ref]})};
 for(const edit of [x=>x.outcome='pass',x=>x.grading_diagnostics.score=100,x=>x.grading_diagnostics.observations[0].review_state='confirmed',x=>x.grading_diagnostics.observations[0].evidence_refs=[{...ref,digest:canonicalDigest('foreign')}],x=>x.grading_diagnostics.observations.push(structuredClone(x.grading_diagnostics.observations[0])),x=>x.grading_diagnostics.omitted_observation_count=-1]){const bad=structuredClone(q);edit(bad);assert.throws(()=>validatePracticalQualityObservation(bad,[ref]));}
 const many=unconfirmedPracticalGradingDiagnostics({rows:Array.from({length:129},(_,i)=>({criterion_id:'criterion-'+i,reported_status:'unknown'})),evidence_refs:[ref]});assert.equal(many.observations.length,128);assert.equal(many.omitted_observation_count,1);
});

test('partial grading cannot close an uncertain process or authorize a following Task',async t=>{
 const {unconfirmedPracticalGradingDiagnostics}=await import('./practical-quality-observation.mjs');const f=fixture(t),original=f.runtime.trial,ref={path:'partial.json',digest:canonicalDigest('partial')};
 f.runtime.trial=async job=>{const r=await original(job);r.output.ready_for_next_root=false;r.output.quality_observation={kind:'practical_quality_observation_v1',scope:'source_reference',outcome:'unknown',fixed_reference:null,evidence_refs:[ref],grading_diagnostics:unconfirmedPracticalGradingDiagnostics({rows:[{criterion_id:'one',reported_status:'pass'}],evidence_refs:[ref]})};r.output.grade={exit_code:0,provider_observation:{artifacts:[ref]}};return r;};
 f.runtime.assess=async job=>{assert.equal(job.input.packet.process_closed,false);assert.equal(job.input.packet.retry_available,false);return{request_digest:canonicalDigest(job),status:'completed',output:choice(job.input.packet,'reference')};};
 const pending=await f.run(),end=await f.run({decision:approve(pending)});assert.equal(end.status,'completed');assert.equal(f.calls.length,1);assert.equal(end.report.execution_suspended,true);assert.equal(end.report.extra_trials,0);assert.equal(end.report.all_attempts[0].observation.outcome,'unknown');
});

test('issue-only diagnostics remain missing quality and use existing AI recovery without Task repetition',async t=>{
 const {unconfirmedPracticalGradingDiagnostics}=await import('./practical-quality-observation.mjs'),f=fixture(t),old=f.runtime.trial,ref={path:'incident.json',digest:canonicalDigest('incident')};f.plan.recovery.required_dimensions.push('quality');
 f.runtime.trial=async job=>{const r=await old(job);r.output.quality_observation={kind:'practical_quality_observation_v1',scope:'source_reference',outcome:'unknown',fixed_reference:null,evidence_refs:[ref],grading_diagnostics:unconfirmedPracticalGradingDiagnostics({evidence_refs:[ref],issue_codes:['preparation_failed']})};r.output.grade={exit_code:0,provider_observation:{artifacts:[ref]}};return r;};
 f.runtime.assess=async job=>{assert.ok(job.input.packet.missing_dimensions.includes('quality'));assert.equal(job.input.packet.observations.scoped_quality.grading_diagnostics.issues[0].code,'preparation_failed');return{request_digest:canonicalDigest(job),status:'completed',output:choice(job.input.packet,'use')};};
 const pending=await f.run(),end=await f.run({decision:approve(pending)});assert.equal(f.calls.length,2);assert.equal(end.report.extra_trials,0);assert.equal(end.report.recovery_decisions.length,2);assert.ok(end.report.all_attempts.every(a=>a.observation.outcome==='unknown'));
});
test('the actual worker retains closed partial artifacts and rejects quality from an unconfirmed grade',async t=>{
 const f=fixture(t),task=join(f.dir,'synthetic-task.mjs'),grader=join(f.dir,'synthetic-grader.mjs');writeFileSync(task,'console.log("synthetic task completed");\n');
 writeFileSync(grader,`import{writeFileSync}from'node:fs';import{join}from'node:path';import{instructionBytesDigest as hash}from ${JSON.stringify(new URL('./instruction-environment.mjs',import.meta.url).href)};import{unconfirmedPracticalGradingDiagnostics}from ${JSON.stringify(new URL('./practical-quality-observation.mjs',import.meta.url).href)};const [root,request_digest,command_digest,invocation_digest,closed]=process.argv.slice(2);const bytes=Buffer.from('{"synthetic_partial":true}');writeFileSync(join(root,'partial.json'),bytes);const refs=[{path:'partial.json',digest:hash(bytes)}];writeFileSync(join(root,'grade-provider.json'),JSON.stringify({request_digest,command_digest,invocation_digest,terminal:closed==='true',provider_ref:'synthetic-grade-only',observation:{kind:'provider_observation_v1',scope:'synthetic partial source',metrics:{input_tokens:4,output_tokens:1,cached_tokens:null},artifacts:refs,quality:{kind:'practical_quality_observation_v1',scope:'source_reference',outcome:'unknown',fixed_reference:null,evidence_refs:refs,grading_diagnostics:unconfirmedPracticalGradingDiagnostics({rows:[{criterion_id:'one',reported_status:'partial'}],evidence_refs:refs})}}}));`);
 const {executePracticalEvaluationWorker}=await import('./practical-evaluation-worker.mjs'),before=process.env.ASK_LOOP_MODEL_CALLS_AUTHORIZED;process.env.ASK_LOOP_MODEL_CALLS_AUTHORIZED='1';
 try{for(const closed of [true,false]){const root=join(f.dir,'worker-'+closed);mkdirSync(root);const files=[{source:task,target:'task.mjs',digest:hash(readFileSync(task))}],job={kind:'trial',key:'synthetic-'+closed,input:{row:{case_id:'local',condition:'baseline',public_input_digest:canonicalDigest(files.map(({target,digest})=>({target,digest})))}}};
  const command={argv:[process.execPath,'task.mjs'],pins:[{path:task,digest:hash(readFileSync(task))}],model_calls:false,timeout_ms:5000},grade={argv:[process.execPath,grader,'{evaluation_control_root}','{evaluation_request_digest}','{evaluation_command_digest}','{evaluation_invocation_digest}',String(closed)],pins:[{path:grader,digest:hash(readFileSync(grader))}],model_calls:true,provider_closure_path:'grade-provider.json',timeout_ms:5000};
  const result=await executePracticalEvaluationWorker({cases:{local:{files,grader:grade}},conditions:{baseline:{command,command_role:'task'}}},job,join(root,'result.json'));assert.equal(result.output.execution_completed,true);assert.equal(result.output.ready_for_next_root,closed);assert.equal(result.output.notes.outcome,'unknown');if(closed){assert.equal(result.output.quality_observation.grading_diagnostics.observations[0].review_state,'unreviewed');assert.equal(result.output.quality_observation.fixed_reference,null);}else assert.equal(result.output.quality_observation,null);
 }}finally{if(before===undefined)delete process.env.ASK_LOOP_MODEL_CALLS_AUTHORIZED;else process.env.ASK_LOOP_MODEL_CALLS_AUTHORIZED=before;}
});

const ablation={asset:'.agents/skills/save/SKILL.md',change:'remove',trace_artifact:'trace.jsonl',
  decision_rule:'Keep only if it prevents duplicate saves without losing drafts.',
  judge:{artifact:'answer.txt',criterion:'Which answer explains recovery more clearly?'}};
const audit=(root,...args)=>spawnSync(process.execPath,[join(import.meta.dirname,'practical-evaluation-cli.mjs'),
  'ablation','--root',root,...args],{encoding:'utf8'});
test('ablation is optional, fixed before approval and does not expose the decision or judge rubric to a trial',async t=>{
  const f=fixture(t);
  f.plan.ablation={...ablation,change:'bogus'};
  await assert.rejects(f.run(),/ablation/);
  for (const trace_artifact of ['answer.txt', 'task-codex-last-message.txt', '../trace']) {
    f.plan.ablation = {...ablation, trace_artifact};
    await assert.rejects(f.run());
  }
  f.plan.ablation=ablation;
  const pending=await f.run();assert.deepEqual(pending.pending_gate.packet.plan.ablation,ablation);
  f.plan.ablation={...ablation,decision_rule:'Shift the goal'};
  await assert.rejects(f.run({decision:approve(pending)}),/approved plan/);
  f.plan.ablation=ablation;await f.run({decision:approve(pending)});
  assert.ok(f.calls.every(job=>!JSON.stringify(job).includes(ablation.judge.criterion)));
  const result=audit(f.root);assert.equal(result.status,0,result.stderr);
  const report=JSON.parse(result.stdout);
  assert.equal(report.evidence_kind,'synthetic');assert.equal(report.assigned,2);
  assert.equal(report.cases[0].matched_pairs,0);assert.equal(report.cases[0].saturation,null);
  assert.ok(report.attempts.every(a=>a.adherence==='unknown'&&a.reported_outcome==='pass'));
  assert.equal(report.application_authorized,false);
});
test('blind pairs require bound answers and trace reviews, swap positions and flag length, flips and leaks',async t=>{
  const f=fixture(t);f.plan.ablation=ablation;f.plan.repetitions=2;
  for(const c of f.plan.conditions)c.context={...context,model:'private-model'};
  const trial=f.runtime.trial;
  const answer=row=>row.condition==='baseline'?'Save again.':'Resume from the previous draft.';
  f.runtime.trial=async job=>{
    const r=await trial(job),row=job.input.row;
    r.output.context_integrity='preserved';
    r.output.task={provider_observation:{artifacts:[{path:'trace.jsonl',digest:canonicalDigest(job)},
      {path:'answer.txt',digest:hash(Buffer.from(answer(row)))}]}};
    return r;
  };
  const end=await f.run({decision:approve(await f.run())});
  const record={items:end.report.all_attempts.map(a=>({attempt_id:a.id,result_digest:a.result_digest,
    trace:{artifact:a.original_result.output.task.provider_observation.artifacts[0],
      access:a.row.condition==='baseline'?'loaded':'not_loaded',leakage:'none_observed'},text:answer(a.row)}))};
  const path=join(f.dir,'private.json'),run=(...args)=>{
    writeFileSync(path,JSON.stringify(record));
    return audit(f.root,'--record',path,...args);
  };
  const read=(...args)=>{const r=run(...args);assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);};
  const first=read('--judge','first'),reverse=read('--judge','reverse');
  assert.doesNotMatch(JSON.stringify([first,reverse]),/baseline|candidate|private-model|trace.jsonl|answer.txt|save\/SKILL|fixture-row|synthetic-check/);
  assert.equal(first.length,2);assert.equal(first[0].A,reverse[0].B);assert.equal(first[0].B,reverse[0].A);
  record.votes=[...first,...reverse].map((packet,i)=>({id:packet.id,choice:i%2===0?'A':packet.A.length>packet.B.length?'A':'B'}));
  const report=read();assert.equal(report.cases[0].matched_pairs,2);assert.equal(report.cases[0].saturation,'ceiling');
  assert.equal(report.pairs[0].preference,'order_sensitive');assert.equal(report.pairs[1].preference,'candidate');
  assert.equal(report.pairs[1].longer_preferred,true);
  record.votes.pop();assert.equal(read().pairs[1].preference,null);
  delete record.votes;
  const row=record.items[0];row.trace.leakage='observed';
  assert.equal(read().cases[0].matched_pairs,1);assert.equal(read().cases[0].saturation,null);
  row.trace.leakage='none_observed';row.trace.access='not_loaded';
  const violated=read();assert.equal(violated.attempts[0].adherence,'violated');
  assert.deepEqual(violated.pairs[0].outcomes,['unknown','unknown']);
  row.trace.access='loaded';row.text='edited';assert.match(run('--judge','first').stderr,/answer/);
  row.text=answer(end.report.all_attempts[0].row);row.trace.artifact.digest=canonicalDigest('different trace');
  assert.match(run().stderr,/trace/);
});

test('an ablation cannot upgrade a failed, unstarted or unapproved slot to a comparable result',async t=>{
  const f=fixture(t);f.plan.ablation=ablation;
  f.runtime.trial=async()=>({status:'running'});
  const start=await f.run(),pending=await f.run({decision:approve(start)});
  await f.run({assessment:choice(pending.pending_recovery,'reference')});
  const result=audit(f.root);assert.equal(result.status,0,result.stderr);
  const report=JSON.parse(result.stdout);assert.equal(report.assigned,2);assert.equal(report.attempts.length,1);
  assert.equal(report.attempts[0].closed,false);assert.deepEqual(report.pairs[0].outcomes,['unknown','unknown']);
  const skipped=fixture(t);skipped.plan.ablation=ablation;
  await skipped.run({decision:{...approve(await skipped.run()),disposition:'rejected'}});
  assert.match(audit(skipped.root).stderr,/not approved/);
});

test('a final message or another name for its bytes is not a trace, even without a judge', async t => {
  const f = fixture(t);
  const {judge, ...unjudged} = ablation;
  f.plan.ablation = unjudged;
  const trial = f.runtime.trial;
  f.runtime.trial = async job => {
    const result = await trial(job);
    result.output.context_integrity = 'preserved';
    const digest = hash(Buffer.from('I read the Skill.'));
    result.output.task = {provider_observation:{artifacts:[
      {path:'task-codex-last-message.txt', digest}, {path:'trace.jsonl', digest}
    ]}};
    return result;
  };
  const end = await f.run({decision:approve(await f.run())});
  const items = end.report.all_attempts.map((a, i) => ({attempt_id:a.id, result_digest:a.result_digest,
    trace:{artifact:a.original_result.output.task.provider_observation.artifacts[i],
      access:i === 0 ? 'loaded' : 'not_loaded', leakage:'none_observed'}}));
  const path = join(f.dir,'review.json');
  writeFileSync(path, JSON.stringify({items}));
  const result = audit(f.root,'--record',path);
  assert.equal(result.status,0,result.stderr);
  const report = JSON.parse(result.stdout);
  assert.ok(report.attempts.every(a => a.adherence === 'unknown' && a.access === 'unknown'));
  assert.equal(report.cases[0].matched_pairs,0);
});

async function unjudgedAudit(t, artifacts) {
  const f = fixture(t);
  const {judge, trace_artifact, ...unjudged} = ablation;
  f.plan.ablation = unjudged;
  const trial = f.runtime.trial;
  f.runtime.trial = async job => {
    const result = await trial(job);
    result.output.context_integrity = 'preserved';
    result.output.task = {provider_observation:{artifacts:artifacts(job.input.row)}};
    return result;
  };
  const end = await f.run({decision:approve(await f.run())});
  const items = end.report.all_attempts.map(a => ({attempt_id:a.id, result_digest:a.result_digest,
    trace:{artifact:a.original_result.output.task.provider_observation.artifacts[0],
      access:a.row.condition === 'baseline' ? 'loaded' : 'not_loaded', leakage:'none_observed'}}));
  const path = join(f.dir,'review.json');
  writeFileSync(path, JSON.stringify({items}));
  return audit(f.root,'--record',path);
}

test('ablation without a judge cannot use an arbitrary provider answer as the execution log', async t => {
  const result = await unjudgedAudit(t, row => [{
    path:row.condition === 'baseline' ? 'answer.txt' : 'custom-response.md', digest:hash(Buffer.from('I checked.'))
  }]);
  assert.equal(result.status,0,result.stderr);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.pairs[0].outcomes, ['unknown','unknown']);
  assert.ok(report.attempts.every(a => a.access === 'unknown'));
});

test('standalone ablation requires an unambiguous recorded digest for the planned log', async t => {
  const path = 'task-codex.stdout.jsonl';
  const valid = {path, digest:canonicalDigest('execution evidence')};
  for (const artifacts of [[{path}], [{path,digest:null}], [{path,digest:''}], [{path,digest:hash(Buffer.alloc(0))}],
    [valid, {path,digest:canonicalDigest('conflicting receipt')}]]) {
    const result = await unjudgedAudit(t, () => artifacts);
    assert.notEqual(result.status,0);
    assert.match(result.stderr, /unbound task trace/);
  }
  const matched = await unjudgedAudit(t, row => [{path, digest:canonicalDigest(row)}]);
  assert.equal(matched.status,0,matched.stderr);
  assert.equal(JSON.parse(matched.stdout).pairs[0].matched,true);
});

test('ordinary and explicit requests stay distinct from approval through Codex stdin and reporting', async t => {
  const f = fixture(t);
  const { prepareNaturalUseExample } = await import('../docs/fixtures/pragmatic-evaluation/natural-use.mjs');
  const { executePracticalEvaluationWorker } = await import('./practical-evaluation-worker.mjs');
  const { buildAgentsBlock, hashText } = await import('./installer-lifecycle.mjs');
  const before = join(f.dir, 'old'), after = join(f.dir, 'new'), out = join(f.dir, 'config');
  for (const dir of [before, after]) {
    mkdirSync(dir);
    mkdirSync(join(dir, '.agent-spectrum-kernel'));
    const agents = buildAgentsBlock(dir === before ? 'Previous rules' : 'Current rules');
    writeFileSync(join(dir, 'AGENTS.md'), agents);
    for (const prefix of ['', 'codex-']) {
      const state = { installer: prefix ? 'agent-spectrum-codex-adapter' : 'agent-spectrum-kernel', install_status: 'installed',
        selection_mode: 'projection_pack', selected_projection_pack: 'daily_delivery', rollback: { files: {}, blocks: {} },
        managed_blocks: { 'AGENTS.md#agent-spectrum-kernel': { sha256: hashText(agents.trimEnd()) } },
        selected_profile: prefix ? 'daily' : 'core', selected_skills: ['skill-router'], managed_files: {}, previous_successful_state: null };
      writeFileSync(join(dir, '.agent-spectrum-kernel', prefix + 'install-state.json'), JSON.stringify(state));
    }
  }
  const fake = join(f.dir, 'fake-codex');
  writeFileSync(fake, '#!' + process.execPath + '\n' + `
    const fs = require('node:fs');
    const text = fs.readFileSync(0, 'utf8');
    const rules = fs.existsSync('AGENTS.md') ? fs.readFileSync('AGENTS.md', 'utf8') : null;
    fs.writeFileSync(process.argv[process.argv.indexOf('--output-last-message') + 1], JSON.stringify({text, rules}));
    console.log(JSON.stringify({type:'turn.completed',usage:{input_tokens:7,output_tokens:3}}));
  `, { mode: 0o700 });
  prepareNaturalUseExample([before, after, out, fake, 'fixture', 'synthetic', 'low'], 'synthetic');
  const { plan, runtime: definition } = JSON.parse(readFileSync(join(out, 'config.json')));
  const settings = JSON.parse(readFileSync(join(out, 'settings.json')));
  assert.ok(settings.cases.lookup.files.every(file => !/task\.md|rubric|scoring/iu.test(file.target)));
  assert.deepEqual(settings.conditions.C.files.slice(0, -1), settings.conditions.D.files.slice(0, -1));
  assert.equal(settings.conditions.A.files.length, 1);
  const runtime = createPracticalEvaluationCommandRuntime({ definition, modelCallsAuthorized: true });
  const run = extra => advancePracticalEvaluation({ root: f.root, plan, runtime, ...extra });
  const start = await run();
  assert.equal(start.status, 'awaiting_evaluation_approval');
  assert.equal(start.attempts, 0);
  const swapped = structuredClone(plan);
  swapped.conditions[3].context.task_prompt = swapped.conditions[0].context.task_prompt;
  await assert.rejects(run({ plan: swapped, decision: approve(start) }), /change approved plan/);
  const wrong = { input: { row: start.pending_gate.packet.planned_rows[0], condition_context: plan.conditions[3].context } };
  await assert.rejects(executePracticalEvaluationWorker(settings, wrong, join(f.dir, 'result.json')), /prompt/);
  const end = await run({ decision: approve(start) });
  assert.equal(end.status, 'completed', JSON.stringify(end.pending_recovery));
  const observed = end.report.all_attempts.map(a => JSON.parse(readFileSync(join(a.original_result.output.evidence_root, 'task-codex-last-message.txt'))));
  const [natural, advanced] = [0, 1].map(i => readFileSync(join(out, 'request-' + i + '.md'), 'utf8'));
  assert.doesNotMatch(natural, /ASK|skill|eval|router/iu);
  assert.ok(advanced.startsWith(natural) && advanced.length > natural.length);
  assert.deepEqual(observed.map(item => item.text), [natural, natural, natural, advanced]);
  assert.deepEqual(observed.map(item => item.rules), [null, ...['Previous rules', 'Current rules', 'Current rules'].map(buildAgentsBlock)]);
  const { trials, contrasts } = end.report.pragmatic.blocks[0];
  assert.ok(trials.every(row => row.outcome === 'unknown'), 'a completed task is not a quality grade');
  assert.deepEqual(contrasts.filter(pair => pair.task_and_criteria_match).map(pair => pair.contrast), ['B-A', 'C-A', 'C-B']);
  assert.ok(contrasts.filter(pair => pair.contrast.startsWith('D-')).every(pair => pair.differences.some(d => d.field === 'task_ref')));
});

test('prompt variants cannot silently enter a matched ablation or leave a condition unspecified', async t => {
  const f = fixture(t);
  f.plan.conditions[0].context = { ...context, task_prompt: { target: 'task.md', digest: hash('one') } };
  await assert.rejects(f.run(), /prompt/);
  f.plan.conditions[1].context = { ...context, task_prompt: { target: 'task.md', digest: hash('two') } };
  f.plan.ablation = ablation;
  await assert.rejects(f.run(), /ablation/);
  assert.equal(f.calls.length, 0);
});
