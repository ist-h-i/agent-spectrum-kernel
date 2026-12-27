import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,realpathSync,rmSync,readFileSync,writeFileSync,mkdirSync,symlinkSync,statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { prepareCoreNativeContract } from './ask-core-native-preparation.mjs';
import { runCoreReceiverSimulation,replayCoreReceiverResult,runActualCoreNativeReceiver,inspectCoreReceiverBudget } from './ask-core-native-receiver.mjs';
import { digest } from './ask-core-bundle-product.mjs';
const scenarios=x=>({plain:x,core:'pass',full:'pass'});
function setup(t){const root=realpathSync(mkdtempSync(join(tmpdir(),'ask-receiver-test-')));t.after(()=>rmSync(root,{recursive:true,force:true}));const preparation=join(root,'preparation'),p=prepareCoreNativeContract(preparation);return {root,preparation,p,result:join(root,'result')};}
function snapshot(root){return {bytes:readFileSync(join(root,'result.json')),mtime:statSync(join(root,'result.json')).mtimeMs};}
test('three actual fixed Node children are synthetic, session independent, saved privately and replayed without calls',async t=>{const s=setup(t),r=await runCoreReceiverSimulation(s.preparation,s.p.plan_digest,s.result,{scenarios:scenarios('pass'),fast:false});assert.equal(r.stop,null);assert.equal(r.accounting.synthetic_process_starts,3);assert.equal(r.accounting.known_consumed_tokens_lower_bound,303);assert.equal(r.model_calls,0);assert.equal(r.actual_native_cli_starts,0);assert.equal(r.live_ready,false);assert.equal(r.semantic_scores,null);for(const x of Object.values(r.trials)){assert.equal(x.capture.cleanup,'closed');assert.equal(x.inspection.status,'supplied_capture_contract_verified');assert.equal(x.receiver.process_starts,1);}const before=snapshot(s.result);assert.equal(replayCoreReceiverResult(s.result,r.result_digest).status,'offline_synthetic_receiver_result_verified');assert.deepEqual(snapshot(s.result),before);assert.equal(statSync(s.result).mode&0o777,0o700);assert.equal(statSync(join(s.result,'result.json')).mode&0o777,0o600);assert.equal(replayCoreReceiverResult(s.result,'sha256:'+'0'.repeat(64)).status,'blocked');});
test('unknown, process failure, malformed output, overflow and permission mismatch stop next children with persisted failures',async t=>{for(const scenario of ['unknown_usage','exit_failure','invalid_utf8','duplicate_json','output_limit','bad_permissions']){const s=setup(t),r=await runCoreReceiverSimulation(s.preparation,s.p.plan_digest,s.result,{scenarios:scenarios(scenario),fast:false});assert.ok(r.stop,scenario);assert.equal(r.accounting.synthetic_process_starts,1);assert.equal(r.slots[1].state,'not_started');assert.equal(replayCoreReceiverResult(s.result,r.result_digest).status,'offline_synthetic_receiver_result_verified',scenario);if(scenario==='unknown_usage')assert.equal(r.accounting.usage_completeness,'unknown');}});
test('receive-time startup/task deadlines kill and close fixed process, never retry',async t=>{for(const scenario of ['startup_timeout','task_timeout']){const s=setup(t),r=await runCoreReceiverSimulation(s.preparation,s.p.plan_digest,s.result,{scenarios:scenarios(scenario),fast:true});assert.equal(r.trials.plain.receiver.time_budget.stop,scenario);assert.equal(r.accounting.synthetic_process_starts,1);assert.equal(r.trials.plain.capture.cleanup,'closed');const unknown=structuredClone(r.trials.plain);unknown.receiver.process_error='group_kill_unknown';unknown.capture.error='group_kill_unknown';assert.equal(inspectCoreReceiverBudget(unknown).status,'supplied_controller_budget_consistent');assert.equal(replayCoreReceiverResult(s.result,r.result_digest).status,'offline_synthetic_receiver_result_verified');}});
test('token post-trial threshold and same-session/different-turn reuse stop remaining work',async t=>{for(const scenario of ['token_threshold','session_reuse']){const s=setup(t),cfg=scenarios('pass');if(scenario==='session_reuse')cfg.core=scenario;else cfg.plain=scenario;const r=await runCoreReceiverSimulation(s.preparation,s.p.plan_digest,s.result,{scenarios:cfg,fast:false});assert.equal(r.stop,scenario==='token_threshold'?'trial_token_threshold':'session_reuse');assert.equal(r.accounting.synthetic_process_starts,scenario==='token_threshold'?1:2);assert.equal(r.slots[2].state,'not_started');assert.equal(replayCoreReceiverResult(s.result,r.result_digest).status,'offline_synthetic_receiver_result_verified');}});
test('allowed test edit is scope-only/no grade; forbidden task edit stops and remains replayable',async t=>{for(const scenario of ['allowed_mutation','forbidden_mutation']){const s=setup(t),r=await runCoreReceiverSimulation(s.preparation,s.p.plan_digest,s.result,{scenarios:scenarios(scenario),fast:false});assert.equal(r.stop,scenario==='allowed_mutation'?null:'task_scope_changed');assert.equal(r.trials.plain.scope.actual_grade,'unknown');assert.equal(r.semantic_scores,null);assert.equal(replayCoreReceiverResult(s.result,r.result_digest).status,'offline_synthetic_receiver_result_verified');}});
test('closed input/roots and real launch deny before writes; output cannot become authority',async t=>{const s=setup(t);assert.throws(()=>runActualCoreNativeReceiver({approved:true,live_ready:true}));await assert.rejects(runCoreReceiverSimulation(s.preparation,s.p.plan_digest,s.result,{scenarios:scenarios('pass'),fast:false,grant:'x'}));await assert.rejects(runCoreReceiverSimulation(s.preparation,s.p.plan_digest,s.preparation,{scenarios:scenarios('pass'),fast:false}));await assert.rejects(runCoreReceiverSimulation(s.preparation,s.p.plan_digest,s.result,{scenarios:scenarios('codex'),fast:false}));const r=await runCoreReceiverSimulation(s.preparation,s.p.plan_digest,s.result,{scenarios:scenarios('pass'),fast:false});await assert.rejects(runCoreReceiverSimulation(s.preparation,s.p.plan_digest,s.result,{scenarios:scenarios('pass'),fast:false}));const p=join(s.result,'result.json'),record=JSON.parse(readFileSync(p));record.live_ready=true;writeFileSync(p,JSON.stringify(record)+'\n');assert.equal(replayCoreReceiverResult(s.result,digest(readFileSync(p))).status,'blocked');});
test('offline replay rejects altered storage, trials, budget and source evidence', async t => {
  const s = setup(t);
  const r = await runCoreReceiverSimulation(s.preparation, s.p.plan_digest, s.result, { scenarios: scenarios('pass'), fast: false });
  assert.equal(r.stop, null);
  assert.equal(replayCoreReceiverResult(s.result, r.result_digest).status, 'offline_synthetic_receiver_result_verified');

  const path = join(s.result, 'result.json'), bytes = readFileSync(path);
  const extra = join(s.result, 'extra');
  mkdirSync(extra, { mode: 0o700 });
  assert.equal(replayCoreReceiverResult(s.result, r.result_digest).status, 'blocked', 'extra directory');
  rmSync(extra, { recursive: true });
  const link = join(s.result, 'link');
  symlinkSync(path, link);
  assert.equal(replayCoreReceiverResult(s.result, r.result_digest).status, 'blocked', 'symlink');
  rmSync(link);

  // Recompute the external digest so each case tests the record itself.
  for (const [name, change] of Object.entries({
    slot: x => x.slots[0].state = 'not_started',
    receiver: x => x.trials.plain.receiver.native_attestation = 'verified',
    baseline: x => x.trials.plain.before.inputs['task.md'].bytes++,
    budget_stop: x => x.trials.plain.receiver.time_budget.stop = 'task_timeout',
    budget_policy: x => x.trials.plain.receiver.time_budget.policy_digest = 'sha256:' + '0'.repeat(64),
    budget_thread: x => x.trials.plain.receiver.time_budget.thread_id = 'changed',
    budget_completion: x => x.trials.plain.receiver.time_budget.completion_received = false,
    budget_stop_clock: x => x.trials.plain.receiver.stop_received_ms = 1,
    source: x => x.source_digests['scripts/ask-core-native-receiver.mjs'] = 'sha256:' + '0'.repeat(64),
    zero_starts: x => { x.trials.plain.receiver.process_starts = 0; x.accounting.synthetic_process_starts = 2; },
  })) {
    const record = JSON.parse(bytes);
    change(record);
    writeFileSync(path, JSON.stringify(record) + '\n');
    assert.equal(replayCoreReceiverResult(s.result, digest(readFileSync(path))).status, 'blocked', name);
  }
});

test('absolute cap applies when controller is delayed; inherited FD3 cannot hold completion past drain',async t=>{for(const scenario of ['controller_delay','pipe_holder']){const s=setup(t),promise=runCoreReceiverSimulation(s.preparation,s.p.plan_digest,s.result,{scenarios:scenarios(scenario==='pipe_holder'?'pipe_holder':'pass'),fast:true});if(scenario==='controller_delay'){const until=Date.now()+3000;while(Date.now()<until){}}const r=await promise;assert.ok(r.stop);assert.equal(r.accounting.synthetic_process_starts,1);if(scenario==='controller_delay')assert.equal(r.trials.plain.receiver.time_budget.stop,'absolute_timeout');else{assert.equal(r.trials.plain.receiver.forced_drain,true);assert.equal(r.trials.plain.capture.cleanup,'unknown');}assert.equal(replayCoreReceiverResult(s.result,r.result_digest).status,'offline_synthetic_receiver_result_verified');}});
test('session-channel overflow, changed intervention and empty extra directory stop next child',async t=>{for(const scenario of ['session_output_limit','intervention_mutation','extra_directory']){const s=setup(t),r=await runCoreReceiverSimulation(s.preparation,s.p.plan_digest,s.result,{scenarios:scenarios(scenario),fast:false});assert.ok(r.stop);assert.equal(r.accounting.synthetic_process_starts,1);assert.equal(replayCoreReceiverResult(s.result,r.result_digest).status,'offline_synthetic_receiver_result_verified');}});
