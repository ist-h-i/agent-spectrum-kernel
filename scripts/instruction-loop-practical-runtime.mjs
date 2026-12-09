import {validateInstructionLoopAssetAuthority} from './instruction-loop-assets.mjs';
import {validateMeasuredSourceAdoptionImport} from './instruction-loop-measured-adoption.mjs';
import {createPracticalChallengeCommandDefinition} from './practical-challenge-worker.mjs';
import {createPracticalReportingGraderCommand,practicalReportingGraderPins} from './practical-reporting-grader.mjs';
import {readInstructionLoopJson} from './instruction-loop-artifact.mjs';
// Existing Full generation/Registry/normal-owner lifecycle, with the practical
// Eval engine in place of a private fixed-catalog grading dependency.
import assert from 'node:assert/strict';
import {inspectInstructionLoopProviderSelection,usesClaudePracticalTrials} from './instruction-loop-provider-policy.mjs';
import {createCodexPracticalCommand,validatePracticalModelConditions} from './practical-codex-adapter.mjs';
import {createClaudePracticalCommand,practicalClaudeSources,validateClaudePracticalOptions} from './practical-claude-adapter.mjs';
import {existsSync,mkdirSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {canonicalDigest,readJsonFileStrict,readStableBytes,writeCanonicalJsonNoReplace,assertNoSymlinkPathSegments} from './content-addressed-store.mjs';
import {instructionBytesDigest as hash,verifyInstructionEnvironment,instructionEnvironmentTrustOptions} from './instruction-environment.mjs';
import {readRetainedFullAuthoring} from './instruction-loop-retained-authoring.mjs';
import {executeNativeInstructionLoopStage} from './instruction-loop-native-host.mjs';
import {fullInstructionInventory,compareFullInstructionContext} from './instruction-loop-full-candidate.mjs';
import {selectInstructionLoopCases} from './instruction-loop-case-selection.mjs';
import {projectInstructionLoopObservation} from './instruction-loop-feedback.mjs';
import {createPracticalEvaluationCommandRuntime} from './instruction-loop-command-runtime.mjs';
import {advancePracticalEvaluation,inspectPracticalEvaluation,validatePracticalAblation} from './practical-evaluation-runner.mjs';
import {readRunJournal} from './instruction-run-journal.mjs';
import {assertIsolatedEvaluationJob} from './practical-isolated-grade-continuation.mjs';
import {inspectSourceApplication,readSourceApplicationRequest,claimSourceApplication,completeSourceApplication,validateSourceApplicationOwner,verifyRetainedSourceApplication} from './instruction-loop-source-application.mjs';

const stages=['generate','register','select','plan','apply','version','cleanup','restore'];
const sourceNames=['instruction-source-version.mjs','instruction-loop-measured-adoption.mjs','practical-challenge-worker.mjs','practical-challenge-evaluation.mjs','practical-session-usage.mjs','instruction-projection-paths.mjs','instruction-loop-reference-preparation.mjs','instruction-loop-reference-evidence.mjs','practical-grade-report-revision.mjs','practical-retained-grade-report.mjs','practical-grade-supplement.mjs','practical-grade-source-binding.mjs','instruction-loop-host-scoring.mjs','instruction-loop-reference-scoring-runtime.mjs','instruction-loop-artifact.mjs','instruction-loop-fixed-scoring.mjs','instruction-loop-fixed-scoring.py','instruction-loop-provider-policy.mjs','instruction-loop-practical-runtime.mjs','practical-reporting-grader.mjs','practical-primary-grading.mjs','practical-host-reporting-policy.mjs','practical-reporting-policy.mjs','practical-saved-command-observation.mjs','instruction-loop-native-host.mjs','instruction-loop-full-candidate.mjs','instruction-loop-retained-authoring.mjs','ask-benchmark-stable-file.mjs','ask-benchmark-atomic-publication.mjs','practical-codex-adapter.mjs','ask-user-comparison.mjs',
  'instruction-loop-feedback.mjs','instruction-loop-result-disposition.mjs','ask-personal-evolution-observation.mjs','instruction-loop-case-selection.mjs','instruction-loop-normal-owner-worker.mjs',
  'instruction-loop-assets.mjs','instruction-loop-source-binding.mjs','instruction-loop-source-application.mjs','instruction-environment.mjs','instruction-environment-compiler.mjs',
  'practical-ablation.mjs','practical-evaluation-runner.mjs','practical-initialization-clearance.mjs','practical-quality-observation.mjs','practical-evaluation-worker.mjs','practical-evaluation-assessor.mjs','instruction-evaluation-recovery.mjs',
  'practical-isolated-grade-continuation.mjs','practical-isolated-grade-continuation-cli.mjs','instruction-loop-command-runtime.mjs','instruction-run-journal.mjs','ask-pragmatic-evaluation-report.mjs','content-addressed-store.mjs','asset-registry.mjs','codex-exec-runner.mjs',...practicalClaudeSources];
const pin=path=>({path,digest:hash(readStableBytes(path,'practical runtime input',16*1024*1024))});
export function fullPracticalControllerPins(){return [...new Map([...new Set([...sourceNames,'supervised-instruction-loop.mjs'])].map(name=>pin(join(import.meta.dirname,name))).concat(practicalReportingGraderPins()).map(p=>[p.path,p])).values()];}
export function validatePracticalTrialPorts(p) {
  const conditions = Object.values(p.practical.conditions ?? {});
  if (!usesClaudePracticalTrials(p)) return validatePracticalModelConditions(p);
  assert.equal(p.adapter,'claude_code','standard Claude trial requires a Claude instruction environment');
  assert.ok(p.kind==='component_practical_instruction_loop_profile_v1','standard Claude trial requires a Component practical profile');
  assert.ok(conditions.length === 2 && p.practical.conditions.baseline?.claude && p.practical.conditions.candidate?.claude,
    'standard Claude trials require Claude in both conditions');
  assert.ok(p.practical.cases.every(c => !c.challenge),'standard Claude trials require single-stage public cases');
  const graderPins=p.practical.cases.flatMap(c=>c.grader?.pins??[]);
  const graderFiles=new Set(graderPins.map(pin=>resolve(pin.path)));
  const graderDigests=new Set(graderPins.map(pin=>pin.digest));
  for (const spec of p.practical.cases) assert.ok(spec.files.every(file=>!graderFiles.has(resolve(file.source))&&!graderDigests.has(file.digest)),
    'Claude public case contains private grader material');
  for (const c of conditions) {
    assert.ok(c.command === undefined && c.codex === undefined,'choose one practical command or model port');
    assert.ok(c.command_role == null || c.command_role === 'task','Claude CLI completion is task evidence; use a separate grader');
    assert.ok(!(c.instructionsSupplements?.length),'standard Claude trials use the frozen instruction projection');
    assert.equal(c.context.task_prompt,undefined,'standard Claude trials use the shared public task file');
    validateClaudePracticalOptions(c.claude,c.context.cli_version);
    assert.equal(c.context.model,c.claude.model);
    assert.equal(c.context.reasoning,c.claude.reasoning);
    assert.equal(c.context.cli_version,p.runtime.cli_version,'Claude CLI version differs from the candidate environment');
    assert.equal(c.context.model,p.runtime.model,'Claude model differs from the candidate environment');
    for (const spec of p.practical.cases) assert.ok(spec.files.some(f => f.target === c.claude.task_file),
      'Claude task_file must be in every case public input inventory');
  }
  assert.equal(canonicalDigest(p.practical.conditions.baseline.claude),canonicalDigest(p.practical.conditions.candidate.claude),
    'both Claude conditions must use the same executable, task, model, effort and timeout');
}
function validateProfilePaths(p){
  inspectInstructionLoopProviderSelection(p);
  validatePracticalTrialPorts(p);
  instructionEnvironmentTrustOptions(p.practical.environmentTrust);
  const evaluation=resolve(p.practical.root);assert.equal(evaluation,p.practical.root,'absolute evaluation root required');
  assertNoSymlinkPathSegments(evaluation,'practical evaluation root',{allowMissingLeaf:true});
  for(const path of [p.storeRoot,p.stateRoot,p.practical.baselineRoot,p.generator.baselineSourceRoot,p.generator.candidateRoot,p.generator.fullRoot,p.generator.stagingRoot,
    ...(p.normal.target===null?[]:[p.normal.target])]){
    assert.equal(resolve(path),path,'absolute host source/owner root required');
    assert.ok(evaluation!==path&&!evaluation.startsWith(path+'/')&&!path.startsWith(evaluation+'/'),'evaluation root overlaps source, Registry, lifecycle state or owner');
  }
  assert.ok(p.protectedRoot!==evaluation&&!p.protectedRoot.startsWith(evaluation+'/'),'evaluation root must not contain the protected host root');
}
export function createFullPracticalInstructionLoopConfiguration(profilePath){
  profilePath=resolve(profilePath);const p=readJsonFileStrict(profilePath,'Full practical profile',16*1024*1024);
  assert.equal(p.kind,'full_practical_instruction_loop_profile_v1');assert.equal(p.policy.evaluation_mode,'practical_v1');
  assert.equal(p.normal.target,p.policy.normal_target);
  if(p.normal.kind!==undefined){assert.equal(p.normal.kind,'ask_source_repository_v1');validateSourceApplicationOwner(p);}
  validateProfilePaths(p);
  const runtime={kind:'full_practical_instruction_loop_runtime_v1',profile_path:profilePath,profile_digest:pin(profilePath).digest,
    source_pins:[...new Map([...sourceNames.map(name=>pin(join(import.meta.dirname,name))),...practicalReportingGraderPins()].map(p=>[p.path,p])).values()]};
  return {policy:{...p.policy,runtime_digest:canonicalDigest(runtime)},runtime};
}
function checkedProfile(definition){
  assert.equal(definition.kind,'full_practical_instruction_loop_runtime_v1');
  for(const item of [...definition.source_pins,{path:definition.profile_path,digest:definition.profile_digest}])assert.equal(pin(item.path).digest,item.digest,'practical runtime source/profile drift');
  const p=readJsonFileStrict(definition.profile_path,'Full practical profile',16*1024*1024);validateProfilePaths(p);
  if(p.generator.provider.caseReselection)readRetainedFullAuthoring(p.generator.provider.retainedAuthoring);
  return p;
}
function save(path,value){writeCanonicalJsonNoReplace({outputPath:path,artifact:value,label:'Full practical lifecycle result',maximumBytes:16*1024*1024});}
function selectionPath(p){return join(p.stateRoot,'practical-selection.json');}
// Called after compareFullInstructionContext and exact environment verification.
// Keep every file in the actual trial, including regenerated Full bindings.
function checkAblationInputs(p, conditions, cases) {
  const { ablation, conditions: configured } = p.practical;
  validatePracticalAblation({ ablation, conditions });
  assert.ok(!cases.some(c => c.challenge), 'ablation requires a single task trace, staged challenges are unsupported');
  assert.equal(canonicalDigest(configured.baseline), canonicalDigest(configured.candidate), 'ablation requires the same task invocation');
  const full = p.kind === 'full_practical_instruction_loop_profile_v1';
  const canonical = path => full ? path.replace(/^\.agents\/skills\//u, 'skills/') : path;
  const asset = canonical(ablation.asset);
  if (full) {
    assert.equal(ablation.change, 'simplify', 'use Component for Skill removal');
    assert.ok(p.generator.skills.some(id => asset === 'skills/' + id || asset.startsWith('skills/' + id + '/')),
      'Full ablation needs a selected Skill');
  }
  const target = path => canonical(path) === asset || canonical(path).startsWith(asset + '/');
  const inventories = conditions.map(c => c.files.map(({target, digest, mode}) => ({target, digest, mode})));
  const [before, after] = inventories.map(files => files.filter(f => target(f.target)));
  assert.ok(before.length && (ablation.change === 'remove' ? !after.length
    : after.length && canonicalDigest(before) !== canonicalDigest(after)), 'ablation target missing, unchanged or wrong operation');
  if (full) for (const files of [before, after]) {
    const projection = prefix => files.filter(f => f.target.startsWith(prefix)).map(f => [canonical(f.target), f.digest]);
    assert.deepEqual(projection('skills/'), projection('.agents/skills/'), 'Full ablation Skill mirrors differ');
  }
  const derived = path => full && (path.startsWith('.agents/prompts/')
    || ['.agent-spectrum-kernel/install-state.json', '.agent-spectrum-kernel/codex-install-state.json'].includes(path));
  const [left, right] = inventories.map(files => files.filter(f => !target(f.target) && !derived(f.target)));
  assert.deepEqual(left, right, 'ablation changed unrelated instruction files');

  // Reporting commands also pin public files. Check their private inputs
  // separately, before the command mixes both sets of pins.
  const withheld = new Set();
  for (const c of cases) {
    for (const pin of c.grader?.pins ?? []) withheld.add(pin.digest);
    if (c.reporting_grader) for (const key of ['requirements', 'evidence_map', 'verification_contract']) {
      withheld.add(c.reporting_grader.config[key].digest);
    }
  }
  for (const files of inventories) assert.ok(files.every(f => !withheld.has(f.digest)),
    'ablation public input contains a grader pin in the instruction environment');

  // A changed instruction cannot remain under a different name in the
  // opposite arm. Unchanged helpers can legitimately belong to several Skills.
  for (const [arm, other] of [[before, inventories[1]], [after, inventories[0]]]) {
    const byPath = new Map(other.map(f => [f.target, f.digest]));
    const exposed = new Set(byPath.values());
    for (const {target, digest} of arm) {
      withheld.add(digest);
      if (byPath.get(target) !== digest) assert.ok(!exposed.has(digest), 'ablation target content copied across conditions');
    }
  }
  for (const c of cases) assert.ok(c.files.every(f => !target(f.target) && !withheld.has(f.digest)),
    'ablation public input contains the target or a grader pin');
}

export function prepareFullPracticalInstructionSelection(p,job){
  assert.ok(p.kind==='full_practical_instruction_loop_profile_v1'||!p.practical.cases.some(c=>c.reporting_grader),'reporting grader requires Full practical profile');
  const fairness=p.kind==='full_practical_instruction_loop_profile_v1'?compareFullInstructionContext({baselineRoot:p.practical.baselineRoot,candidateRoot:job.input.candidate.full_root,skills:p.generator.skills,reviewFindingContract:p.generator.reviewFindingContract}):
    {comparison:'complete_declared_component_environments',ambient_context:'Unknown',per_asset_causality_implied:false};
  const feedback=projectInstructionLoopObservation(job.input.observation);
  const selected=selectInstructionLoopCases({...p.selection,catalog:job.input.catalog,changedTags:[...new Set([...(p.selection.changedTags??[]),...feedback.tags])]});
  const claudeTrials=usesClaudePracticalTrials(p);
  const claudeGraderDigests=claudeTrials?new Set(p.practical.cases.flatMap(c=>(c.grader?.pins??[]).map(pin=>pin.digest))):null;
  const environments={baseline:{root:p.practical.baselineRoot,digest:p.baselineEnvironmentObjectDigest},candidate:{root:job.input.candidate.full_root,digest:job.input.candidate.environment_object_digest}};
  const conditions=Object.entries(environments).map(([id,source])=>{
    const {environment,files}=verifyInstructionEnvironment({storeRoot:p.storeRoot,environmentObjectDigest:source.digest,
      trustedAssetAuthorityContexts:p.generator?.trustedAuthorityContexts??p.environmentTrust?.trustedAssetAuthorityContexts??[],...instructionEnvironmentTrustOptions(p.practical.environmentTrust),...instructionEnvironmentTrustOptions(p.environmentTrust)});
    const inventory=fullInstructionInventory(source.root);
    assert.equal(canonicalDigest(inventory.map(f=>({path:f.path,raw_digest:f.sha256}))),canonicalDigest(files.map(f=>({path:f.path,raw_digest:f.raw_digest}))),'practical source projection drift');
    const configured=p.practical.conditions[id];assert.ok(configured,'both practical conditions required');
    let command = configured.command;
    if (configured.codex) command = createCodexPracticalCommand({settingsPath:join(p.stateRoot,'codex-'+id+'-settings.json'),
      options:configured.codex,evidenceKind:p.practical.evidence_kind});
    if (configured.claude) {
      assert.equal(environment.adapter,'claude_code','Claude trial environment adapter drift');
      assert.equal(environment.runtime.cli_version,configured.context.cli_version,'Claude trial environment version drift');
      assert.equal(environment.runtime.model,configured.context.model,'Claude trial environment model drift');
      assert.ok(inventory.every(file=>!claudeGraderDigests.has(file.sha256)),'Claude trial projection contains private grader material');
      command = createClaudePracticalCommand({settingsPath:join(p.stateRoot,'claude-'+id+'-settings.json'),
        options:configured.claude,version:configured.context.cli_version,evidenceKind:p.practical.evidence_kind});
    }
    return {id,context:{...configured.context,environment_ref:source.digest,projection_inventory_digest:canonicalDigest(inventory)},
      files:inventory.map(f=>({source:join(source.root,f.path),target:f.path,digest:f.sha256,mode:f.mode})),
      command,
      codex:configured.codex??null,claudeTask:configured.claude !== undefined,instructionsSupplements:configured.instructionsSupplements??[],
      command_role:configured.codex?'task':configured.command_role??'task',environment_id:environment.environment_id};
  });
  const cases=selected.case_ids.map(id=>{const spec=p.practical.cases.find(c=>c.id===id),catalog=job.input.catalog.find(c=>c.id===id);assert.ok(spec,'selected case missing public local configuration');
    assert.equal(canonicalDigest(spec.files.map(({target,digest})=>({target,digest}))),catalog.public_input_digest,'case file inventory differs from approved catalog');return spec;});
  if (p.practical.ablation !== undefined) checkAblationInputs(p, conditions, cases);
  const worker=join(import.meta.dirname,'practical-evaluation-worker.mjs'),settingsPath=join(p.stateRoot,'practical-worker-settings.json');
  const gradedCases=cases.map((c,index)=>c.reporting_grader?{...c,grader:createPracticalReportingGraderCommand({
    settingsPath:join(p.stateRoot,'reporting-grader-'+index+'-settings.json'),spec:c,conditions,evidenceKind:p.practical.evidence_kind})}:c);
  const settings={evidence_kind:p.practical.evidence_kind,cases:Object.fromEntries(gradedCases.map(c=>[c.id,{files:c.files,...(c.grader?{grader:c.grader}:{}),...(c.challenge?{challenge:c.challenge}:{})}])),
    conditions:Object.fromEntries(conditions.map(c=>[c.id,{files:c.files,command:c.command,command_role:c.command_role,codex:c.codex,
      ...(c.claudeTask?{claude_task:true}:{}),instructionsSupplements:c.instructionsSupplements}])),
    ...(p.practical.observation_path===undefined?{}:{observation_path:p.practical.observation_path})};
  save(settingsPath,settings);const settingsPin=pin(settingsPath);
  const runtime={...(claudeTrials?{claude_trial_auth:true}:{}),
    commands:{trial:{argv:[process.execPath,worker,settingsPath,settingsPin.digest,'execute'],inspect_argv:[process.execPath,worker,settingsPath,settingsPin.digest,'inspect'],
    pins:[settingsPin,pin(worker),pin(join(import.meta.dirname,'practical-quality-observation.mjs')),pin(join(import.meta.dirname,'instruction-loop-fixed-scoring.mjs'))],model_calls:conditions.some(c=>c.command.model_calls)||gradedCases.some(c=>c.grader?.model_calls)}}};
  if(cases.some(c=>c.challenge))runtime.commands.trial=createPracticalChallengeCommandDefinition(settingsPath);
  if(p.practical.assessor){const settings=join(p.stateRoot,'practical-assessor-settings.json'),providerPins=[];
    if(p.practical.assessor.kind==='codex'&&p.practical.assessor.executableDigest!==undefined){
      assert.equal(resolve(p.practical.assessor.executable),p.practical.assessor.executable,'absolute pinned recovery executable required');
      assert.match(p.practical.assessor.executableDigest,/^sha256:[a-f0-9]{64}$/u);
      const provider=pin(p.practical.assessor.executable);assert.equal(provider.digest,p.practical.assessor.executableDigest,'recovery executable drift');providerPins.push(provider);
    }
    save(settings,p.practical.assessor);
    const assessor=join(import.meta.dirname,'practical-evaluation-assessor.mjs'),settingsPin=pin(settings);
    runtime.commands.assess={argv:[process.execPath,assessor,settings,settingsPin.digest],pins:[settingsPin,pin(assessor),...providerPins],model_calls:p.practical.assessor.kind!=='fixture'};}
  const plan={kind:'practical_evaluation_plan_v1',id:p.policy.id,goal:feedback.goal,runtime_digest:canonicalDigest(runtime),evidence_kind:p.practical.evidence_kind,
    ...(p.practical.ablation === undefined ? {} : {ablation:p.practical.ablation}),
    conditions:conditions.map(({id,context})=>({id,context})),cases:cases.map(({id,task_ref,input_ref,success_criteria_ref})=>({id,task_ref,input_ref,success_criteria_ref,
      public_input_digest:job.input.catalog.find(c=>c.id===id).public_input_digest})),repetitions:p.policy.repetitions,recovery:p.practical.recovery,global_context:p.practical.global_context};
  const value={...selected,source_request_digest:canonicalDigest(job),source_profile_digest:canonicalDigest(p),full_context_comparison:fairness,practical_plan:plan,practical_plan_digest:canonicalDigest(plan),
    practical_runtime:runtime,practical_root:p.practical.root,quality_plan:'User-owned public checks/rubrics; unavailable quality stays unknown. Not formal primary admission.'};
  save(selectionPath(p),value);return value;
}
function evaluationOutput(job,state){
  if(state.report)state={...state,report:{...state.report,measured_context:`Declared complete instruction projections and public tasks are frozen; actual use/effect requires the recorded case evidence. Candidate source ${job.input.candidate.source_revision??'Unknown'}.`}};
  return {request_digest:canonicalDigest(job),status:state.status==='completed'?'completed':'awaiting_ai_recovery',output:state.status==='completed'?
    {practical_status:'completed',report:state.report,trials:state.report.all_attempts.map(a=>({...a.original_result.output,row:a.row,status:a.original_result.status})),formal_admission_implied:false}:
    {practical_status:state.status,pending_recovery:state.pending_recovery,pending_recovery_digest:state.pending_recovery_digest}};
}
export function createFullPracticalInstructionLoopRuntime({definition,modelCallsAuthorized=false}){
  const runtime=createPracticalLifecycleRuntime({definition,modelCallsAuthorized,readProfile:()=>checkedProfile(definition),executeStage:executeNativeInstructionLoopStage,
    inspectStage:(p,job,context)=>p.normal.kind==='ask_source_repository_v1'?inspectSourceApplication(p,job,context):null,
    validateCoordinatorRoot(root,p){
      for(const path of [p.practical.root,p.storeRoot,p.stateRoot,p.practical.baselineRoot,p.generator.baselineSourceRoot,p.generator.candidateRoot,p.generator.fullRoot,p.generator.stagingRoot,
        ...(p.normal.target===null?[]:[p.normal.target])])assert.ok(root!==path&&!root.startsWith(path+'/')&&!path.startsWith(root+'/'),'coordinator overlaps evaluation, source, state or owner');
    }});
  runtime.validateCompletedImport=(value,{policy})=>validateMeasuredSourceAdoptionImport(value,{profile:checkedProfile(definition),policy});
  runtime.validateReferenceEvidence=()=>{const p=checkedProfile(definition);assert.ok(p.normal.target===null||p.normal.kind==='ask_source_repository_v1','reference evidence supports source application or explicit result-only review');};
  for(const [name,method] of Object.entries({sourceApplicationRequest:readSourceApplicationRequest,sourceApplicationClaim:claimSourceApplication,sourceApplicationComplete:completeSourceApplication}))
    runtime[name]=(...args)=>{const p=checkedProfile(definition);assert.equal(p.normal.kind,'ask_source_repository_v1','no source application capability');return method(p,...args);};
  return runtime;
}
export function createPracticalLifecycleRuntime({definition,modelCallsAuthorized=false,readProfile,executeStage,validateCoordinatorRoot,inspectStage=null}){
  const p=readProfile(),digest=canonicalDigest(definition);
  const stageResult=(job,output)=>({request_digest:canonicalDigest(job),status:output?.kind==='component_authoring_pending_v1'?'awaiting_authoring':output?.kind==='source_application_pending_v1'?'awaiting_source_application':'completed',output});
  const folder=job=>join(p.stateRoot,'stages',canonicalDigest(job).slice(7)),resultPath=job=>join(folder(job),'result.json');
  const handoffPath=job=>join(folder(job),['apply','restore'].includes(job.kind)?'source-application-prepared.json':'authoring-prepared.json');
  const prepared=job=>{const stored=readJsonFileStrict(selectionPath(p),'practical selection',16*1024*1024);assert.equal(canonicalDigest(stored),canonicalDigest(job.input.selection),'approved practical selection drift');return stored;};
  const allocate=(job,resumable=false)=>{assertNoSymlinkPathSegments(folder(job),'practical lifecycle stage',{allowMissingLeaf:true});
    mkdirSync(dirname(folder(job)),{recursive:true,mode:0o700});
    if(!existsSync(folder(job)))mkdirSync(folder(job),{mode:0o700});else assert.ok(resumable,'stage already allocated; inspect instead of replay');
    save(join(folder(job),'request.json'),job);};
  const evaluate=async(job,{root,assessment=null})=>{
    if(job.kind==='evaluate_continuation')assertIsolatedEvaluationJob(job,root,{execute:true});
    readProfile();allocate(job,true);const selection=prepared(job),runtime=createPracticalEvaluationCommandRuntime({definition:selection.practical_runtime,modelCallsAuthorized});
    const state=await advancePracticalEvaluation({root:selection.practical_root,plan:selection.practical_plan,runtime,assessment,
      inheritedApproval:{root,job_digest:canonicalDigest(job)}});
    const result=evaluationOutput(job,state);if(result.status==='completed')save(resultPath(job),result);return result;
  };
  const runtime={digest,evaluate,resumeEvaluation:evaluate,
    validateCoordinatorRoot(root){validateCoordinatorRoot(root,p);},
    async inspect(job,context={}){readProfile();if(job.kind==='evaluate_continuation')assertIsolatedEvaluationJob(job,context.root,{execute:false});if(existsSync(resultPath(job))){
      const cached=readJsonFileStrict(resultPath(job),'lifecycle result',16*1024*1024);
      if(p.normal.kind==='ask_source_repository_v1')try{
        if(job.kind==='apply'){const current=inspectSourceApplication(p,job,context);assert.equal(current?.kind,'ask_source_application_v1');assert.equal(canonicalDigest(current),canonicalDigest(cached.output),'source completion changed after caching');}
        if(job.kind==='version'&&job.input.action==='activate'||job.kind==='cleanup'&&job.input.disposition==='applied')verifyRetainedSourceApplication(p,job.input.application??null,{root:context.root,job});
      }catch(error){const issue={request_digest:canonicalDigest(job),reason:String(error.message).slice(0,2048)};save(join(folder(job),'source-inspection-'+canonicalDigest(issue).slice(7)+'.json'),issue);return {request_digest:canonicalDigest(job),status:'unknown',inspection_issue:issue};}
      return cached;
    }
      if(['evaluate','evaluate_continuation'].includes(job.kind)){
        const selection=prepared(job);
        if(existsSync(selection.practical_root)){
          const state=inspectPracticalEvaluation(selection.practical_root);
          if(state.status==='completed'){const result=evaluationOutput(job,state);save(resultPath(job),result);return result;}
          if(['awaiting_ai_recovery','ai_assessment_uncertain'].includes(state.status))return evaluationOutput(job,state);
        }
        return {request_digest:canonicalDigest(job),status:'resumable'};
      }
      if(inspectStage)try{
        let preparedHandoffDigest;
        if(job.kind==='generate'&&existsSync(handoffPath(job))){const receipt=readInstructionLoopJson(handoffPath(job),'prepared host handoff');
          assert.equal(receipt.request_digest,canonicalDigest(job));assert.equal(receipt.status,'awaiting_authoring');assert.equal(receipt.output.kind,'component_authoring_pending_v1');preparedHandoffDigest=receipt.output.handoff_digest;}
        const output=await inspectStage(p,job,{...context,preparedHandoffDigest});
        if(output!==null){const result={...stageResult(job,output),inspection:{recovered_from_owned_evidence:true}};if(result.status==='completed')save(resultPath(job),result);return result;}
      }catch(error){
        const issue={request_digest:canonicalDigest(job),reason:String(error.message).slice(0,2048)};
        save(join(folder(job),'inspection-'+canonicalDigest(issue).slice(7)+'.json'),issue);
        return {request_digest:canonicalDigest(job),status:'unknown',inspection_issue:issue};
      }
      return {request_digest:canonicalDigest(job),status:'unknown'};},
    async preflight(job){readProfile();if(job.kind==='version')validateInstructionLoopAssetAuthority(p.assetAuthority);assert.ok(!existsSync(folder(job)),'stage already allocated; inspect instead of replay');
      if(job.kind==='generate'&&(p.generator?.provider.kind==='codex'||p.candidate?.authoring?.provider.kind==='codex'))assert.equal(modelCallsAuthorized,true,'generation model calls not authorized');
      assertNoSymlinkPathSegments(folder(job),'practical lifecycle stage',{allowMissingLeaf:true});}
  };
  for(const kind of stages)runtime[kind]=async(job,context={})=>{
    readProfile();allocate(job);const output=kind==='select'?prepareFullPracticalInstructionSelection(p,job):await executeStage(p,job,{...context,modelCallsAuthorized});
    const result=stageResult(job,output);if(result.status==='completed')save(resultPath(job),result);else save(handoffPath(job),result);return result;};
  return runtime;
}
