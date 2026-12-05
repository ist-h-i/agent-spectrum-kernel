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
import {writeFileSync, mkdirSync} from 'node:fs';
import {practicalReportingGraderPins} from './practical-reporting-grader.mjs';
import {fullPracticalControllerPins,prepareFullPracticalInstructionSelection} from './instruction-loop-practical-runtime.mjs';
import {createComponentInstructionLoopConfiguration, createComponentInstructionLoopRuntime} from './instruction-loop-component-runtime.mjs';
import {inspectAblation} from './practical-ablation.mjs';
const approve=s=>({disposition:'approved',packet_digest:canonicalDigest(s.pending_gate),reason:'Synthetic exact human decision.'});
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
