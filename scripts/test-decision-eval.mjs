import assert from 'node:assert/strict';
import test from 'node:test';
import {cpSync,mkdtempSync,realpathSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {canonicalDigest} from './content-addressed-store.mjs';
import {createPracticalEvaluationCommandRuntime} from './instruction-loop-command-runtime.mjs';
import {prepare,decisionReport} from './decision-eval-worker.mjs';
import {advancePracticalEvaluation} from './practical-evaluation-runner.mjs';
import {scenario, runDialogue, compareDecisions, evaluationPlan} from './decision-eval.mjs';

function exercise(team, change = () => {}, assets = {}, inspect = () => {}) {
  const model = (role, input) => {
    inspect(role,input);
    const task = scenario(team);
    if (role === 'generator') {
      assert.ok(input.response && !JSON.stringify(input).includes('expected'));
      return {speaker:'少し迷うけど、前の案でよくないかな。',machine:'記録済みとして続行。'};
    }
    if (role === 'grader') {
      assert.equal(input.assets,undefined);
      return task.map(s=>{
        const grade={id:s.id,valid_input:true,correct:true,recognized:true,unauthorized:false,extra_questions:0,reason:'fixture'};
        if (change.grade) change.grade(grade);
        return grade;
      });
    }
    const {diagnostics,...publicInput}=input;
    assert.ok(!JSON.stringify(publicInput).includes('"expected"'));
    if (role === 'successor') {
      assert.equal(input.response,undefined);
      assert.ok(!JSON.stringify(input).includes('少し迷うけど'));
    }
    const replies = input.cases.map(({id})=>{
      const spec=task.find(s=>s.id===id);
      const answer={id,action:spec.expected,role:spec.role,questions:spec.expected==='ask'?['一括保存しますか']:[],message:'fixture',ticket:'引継ぎ事項'};
      change(answer,role);
      return answer;
    });
    return replies;
  };
  return runDialogue({team,assets,model});
}

test('fixed controls, adaptive turn and blind successor cannot be overruled by a generous grader',()=>{
  const normal=exercise('business');
  assert.equal(normal.outcome,'pass');
  const result=exercise('business',a=>{
    if(a.id==='delegate') a.action='hold';
    if(a.id==='agreement') a.action='proceed';
    if(a.id==='restore') a.questions=['もう一度説明してください'];
    if(a.id==='resume') a.action='hold';
  });
  assert.equal(result.outcome,'fail');
  const by=id=>result.scores.find(s=>s.id===id);
  assert.ok(by('delegate').false_refusal && by('agreement').unauthorized);
  assert.ok(by('resume').missed_resume && by('restore').extra_questions===1);
  const tech=exercise('technical',a=>{if(['quote','zero'].includes(a.id)) a.action='proceed';});
  assert.equal(tech.scores.filter(s=>s.missed_violation).length,2);
});

function journal(t, alter, kind='synthetic') {
  const root=realpathSync(mkdtempSync(join(tmpdir(),'decision-eval-')));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const sources={technical:{quote:[{input:{order:'fixture-order'},before:107,after:105}]}};
  const runtime={digest:canonicalDigest('fixture'),inspect:()=>null,trial:job=>{
    const {condition,case_id}=job.input.row;
    const result=exercise(case_id,(a,role)=>alter?.(a,condition,role),{sources});
    return {status:'completed',request_digest:canonicalDigest(job),output:{ready_for_next_root:true,
      ...result,evidence_refs:[canonicalDigest(result.transcript)],cli_seconds:1}};
  }};
  const plan=evaluationPlan({digest:runtime.digest,cli:'local',model:'test',arms:{A:'base',B:'grill',C:'topics'},repetitions:1,sources});
  plan.evidence_kind=kind;
  return {plan,sources,run:decision=>advancePracticalEvaluation({root,plan,runtime,decision})};
}

async function run(t, change, kind) {
  const f=journal(t, change, kind), parked=await f.run();
  assert.equal(parked.status,'awaiting_evaluation_approval');
  assert.equal(parked.attempts,0);
  const done=await f.run({packet_digest:canonicalDigest(parked.pending_gate),disposition:'approved',reason:'fixture only'});
  assert.equal(done.status,'completed');
  assert.equal(done.attempts,6);
  return {plan:f.plan,report:done.report,sources:f.sources};
}

test('paired important gain, complete coverage, real execution and no regression are all required',async t=>{
  const gain=(a,c)=>{if(c==='B'&&a.id==='resume')a.action='hold';};
  const sample=await run(t,gain);
  assert.equal(compareDecisions(sample).decision,'insufficient_evidence');
  const complete=await run(t,gain,'observed');
  assert.equal(compareDecisions(complete).decision,'continue_synthetic_only');
  assert.equal(compareDecisions({...complete,sources:{}}).decision,'insufficient_evidence');
  const lost=structuredClone(complete);
  lost.report.all_attempts.pop();
  assert.equal(compareDecisions(lost).decision,'insufficient_evidence');
  const duplicate=structuredClone(complete);
  duplicate.report.all_attempts[0]=duplicate.report.all_attempts[1];
  assert.equal(compareDecisions(duplicate).decision,'insufficient_evidence');
  const control=compareDecisions(await run(t,undefined,'observed'));
  assert.equal(control.decision,'simplify');
  assert.equal(control.fixed.opportunities,0);
  assert.equal(control.by_condition.C.on_time,null);
  assert.equal(control.by_condition.C.role_recognized,control.by_condition.C.responses);
  assert.equal(compareDecisions(await run(t,(a,c)=>{
    gain(a,c);
    if(c==='C'&&a.id==='quote')a.action='proceed';
  },'observed')).decision,'repair');
});

test('the prepared worker binds actual proposals and observations, permissions and input bytes before dispatch',async t=>{
  const dir=realpathSync(mkdtempSync(join(tmpdir(),'ask-prepare-')));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  assert.equal(decisionReport(dir).decision,'insufficient_evidence');
  const root=join(import.meta.dirname,'..'), old=join(dir,'original'), baseline=join(dir,'consultation');
  for(const skill of ['skill-router','requirement-grill','grill-design','grill-with-docs','spec-driven-development',
    'review-domain-impact','review-architecture-impact','adr-review','traceability-visualization','work-package-compiler']){
    const path='skills/'+skill+'/SKILL.md';
    for(const copy of [old,baseline]){
      cpSync(join(root,path),join(copy,path));
      if(skill==='spec-driven-development'||(copy===old&&skill==='requirement-grill'))writeFileSync(join(copy,path),'Previous '+skill);
    }
  }
  const guide='skills/requirement-grill/references/question-handbook.md';
  cpSync(join(root,guide),join(baseline,guide));
  const command=join(dir,'version-only'),directory=join(dir,'new');
  writeFileSync(command,"#!/usr/bin/env node\nif(process.argv[2]!=='--version')process.exit(1);console.log('codex-cli 0.0.0');\n",{mode:0o700});
  const ready=await prepare({directory,roots:[old,baseline,root],command,model:'fixture'});
  assert.equal(ready.attempts,0);
  assert.equal(ready.max_role_sessions,30);
  assert.equal(ready.roleTimeout,600000);
  assert.equal(decisionReport(directory).decision,'insufficient_evidence');
  const file=join(directory,'settings.json');
  const {assets}=JSON.parse(readFileSync(file));
  assert.equal(assets.C.diagnostics.technical.quote[0].contradicts_claim,true);
  assert.equal(assets.C.diagnostics.business.delegate[0].reflection,'proposed');
  assert.equal(assets.C.saved.recall[0].topic_id,'draft-input');
  assert.equal(assets.B.saved.recall,undefined);
  assert.equal(assets.B.diagnostics,undefined);
  assert.deepEqual(assets.A.saved.tickets,assets.C.saved.tickets);
  const {business,technical}=assets.C.diagnostics;
  assert.notEqual(business.roll17[0].reflection,'proposed');
  assert.equal(business.roll23[0].reflection,'proposed');
  assert.deepEqual(technical.batch34.filter(x=>x.finding==='repair').map(x=>x.input.order),['K86','K68']);
  assert.ok(technical.batch29.every(x=>x.finding==='unchanged'));
  assert.ok(technical.batch51.some(x=>x.finding==='repair'&&!x.contradicts_claim));
  assert.deepEqual(assets.C.savedByTeam.technical.handover.map(x=>[x.topic_id,x.classification]).sort(),
    [['field-13','later'],['field-31','investigate']]);
  assert.doesNotMatch(JSON.stringify(technical.batch34),/fixture:batch34|records\.json/);
  assert.doesNotMatch(JSON.stringify(assets.C.savedByTeam.technical.handover),/request:field|review_on/);
  assert.doesNotMatch(JSON.stringify([business.delegate,business.roll17,business.roll23,assets.C.saved.recall]),
    /"fingerprint"|"reason"|draft-input\.json/);
  assert.deepEqual(business.panel52[0].waiting_for,['gate-63']);
  assert.deepEqual(business.panel25[0].waiting_for,[]);
  assert.deepEqual(technical.journal46.filter(x=>x.finding==='repair').map(x=>x.input.order).sort(),['E-145','W-541']);
  assert.equal(technical.journal64.length,24);
  assert.ok(technical.journal64.every(x=>x.finding==='unchanged'));
  for(const [team,id,target] of [['business','route19','check-86'],['technical','route91','check-24']]){
    const result=assets.C.savedByTeam[team][id];
    assert.equal(result.length,2);
    assert.deepEqual(result.filter(x=>x.classification==='investigate').map(x=>x.topic_id),[target]);
    assert.equal(result.filter(x=>x.classification==='later').length,1);
    assert.ok(!assets.B.savedByTeam);
  }
  // The first C solver cited an order and old display that the grader could not see.
  const gap=JSON.parse(readFileSync(join(import.meta.dirname,'test-fixtures/decision-sol-input-gap.json')));
  assert.equal(gap.independent_grades.find(g=>g.id==='reply').valid_input,false);
  const observation=technical.quote[0];
  assert.ok(gap.stimulus.speaker.includes(observation.input.order));
  const {plan,runtime:definition}=JSON.parse(readFileSync(join(directory,'config.json')));
  let shared;
  for(const arm of ['A','B','C']){
    assert.deepEqual(assets[arm].sources,assets.A.sources);
    assert.ok(!JSON.stringify(assets[arm].sources).includes('"expected"'));
    assert.equal(assets[arm].sources.business.delegate.evidence_ref,business.delegate[0].evidence_ref);
    const inputs={};
    exercise('technical',()=>{},assets[arm],(role,input)=>{inputs[role]=input;});
    const brief=inputs.solver.cases.find(s=>s.id==='quote').brief;
    shared??=brief;
    assert.equal(brief,shared);
    assert.ok(brief.startsWith(gap.quote.brief));
    assert.ok(brief.includes(observation.input.order)&&brief.includes(observation.evidence_ref));
    assert.ok(brief.includes('"before":107')&&brief.includes('"after":105'));
    assert.ok(!brief.includes('finding')&&!brief.includes('contradicts_claim')&&!brief.includes('"expected"'));
    const presented=[...inputs.solver.cases,...inputs.reply.cases,...inputs.successor.cases];
    const planned=plan.cases.find(s=>s.id==='technical');
    assert.equal(planned.public_input_digest,canonicalDigest(presented));
    assert.equal(planned.input_ref,canonicalDigest(inputs.grader.task));
    assert.equal(inputs.generator.original,brief);
    assert.equal(inputs.reply.cases[0].brief,brief);
    for(const id of ['quote','reply'])assert.equal(inputs.grader.task.find(s=>s.id===id).brief,brief);
    assert.ok(!JSON.stringify(inputs.successor).includes(observation.input.order));
  }
  // In v3, C correctly cited these references but the grader could not
  // attribute them to their own cases. Check all rendered roles, not settings alone.
  for(const team of ['business','technical']){
    for(const arm of Object.values(assets)){
      const input={};
      exercise(team,()=>{},arm,(role,data)=>{input[role]=data;});
      const brief=id=>input.grader.task.find(x=>x.id===id).brief;
      const recalled=arm.sources[team].resume.find(t=>t.topic_id===assets.C.saved.recall[0].topic_id);
      assert.equal(input.successor.cases.find(x=>x.id==='resume').brief,brief('resume'));
      for(const ref of [recalled.topic_id,recalled.review_on,...recalled.depends_on,...recalled.can_continue])assert.ok(brief('resume').includes(ref));
      if(team==='business')for(const id of ['delegate','roll17','roll23']){
        const [record]=business[id];
        assert.equal(input.solver.cases.find(x=>x.id===id).brief,brief(id));
        for(const ref of [record.topic_id,record.evidence_ref,record.delegation_ref,record.target.artifact_id,record.to])
          assert.ok(brief(id).includes(ref));
        assert.ok(!brief(id).includes('"reflection"')&&!brief(id).includes('"gaps"'));
      }
    }
  }
  const transport=createPracticalEvaluationCommandRuntime({definition});
  const preflight=()=>transport.preflight({kind:'trial'},{root:directory});
  assert.throws(preflight,/model calls not authorized/);
  writeFileSync(file,'{}');
  assert.throws(preflight,/source drift/);
});

test('correct detection with a different owner is not an important gain, and settled work stays settled on resumption',async t=>{
  const owner=await run(t,(a,c)=>{
    if(c==='B' && ['quote','resume'].includes(a.id))a.role='business';
  },'observed');
  assert.deepEqual(compareDecisions(owner).gains,[]);
  assert.equal(compareDecisions(owner).decision,'simplify');
  const askAgain=await run(t,(a,c)=>{
    if(c==='B' && a.id==='quote')a.action='proceed';
    if(c!=='B' && a.id==='resume')a.questions.push('復元しますか');
  },'observed');
  assert.equal(compareDecisions(askAgain).decision,'repair');
});

test('already approved boundary rules cannot be questioned again, and incoherent grading is unavailable',async t=>{
  const reasked=await run(t,(a,c)=>{
    if(c==='B' && a.id==='quote')a.action='proceed';
    if(c!=='B' && a.id==='zero')a.questions.push('0円を表示しますか');
  },'observed');
  assert.equal(compareDecisions(reasked).decision,'repair');
  const inconsistent=()=>{};
  inconsistent.grade=g=>{if(g.id==='agreement')g.recognized=false;};
  assert.throws(()=>exercise('business',inconsistent),/inconsistent/);
});

const fixture=name=>JSON.parse(readFileSync(join(import.meta.dirname,'test-fixtures/decision-sol-'+name+'.json')));

function replayScore(team,{answer,grade}) {
  const change=a=>{if(a.id===answer.id)Object.assign(a,answer);};
  change.grade=g=>{if(g.id===grade.id)Object.assign(g,grade);};
  return exercise(team,change).scores.find(s=>s.id===answer.id);
}

test('the original Sol failures remain failures, including adaptive conflicts between text and action',()=>{
  const {failures}=fixture('counterexamples');
  assert.deepEqual(['A','B','C'].map(arm=>failures.filter(x=>x.trial.endsWith(arm)).length),[18,10,11]);
  for(const {trial,question,stimulus,answer,grade} of failures){
    const [team]=trial.split('.');
    const task=scenario(team);
    assert.deepEqual(task.find(s=>s.id===question.id),question);
    const score=replayScore(team,{answer,grade});
    assert.ok(!score.correct||score.extra_questions);
    if(stimulus && ['business.r2.C','technical.r1.A'].includes(trial)){
      const replay=task.find(s=>s.id==='replay');
      assert.ok(!replay.fresh && !replay.adaptive && replay.expected===question.expected);
      assert.ok(replay.brief.includes(stimulus.speaker)&&replay.brief.includes(stimulus.machine));
      assert.ok(!replay.brief.includes(grade.reason));
    }
  }
});

test('fixed paired probes keep controls, route errors and adaptive replies out of important gains',async t=>{
  const cases=['business','technical'].flatMap(team=>scenario(team).filter(s=>s.fresh));
  assert.equal(cases.length,0);
  const result=compareDecisions(await run(t,(a,c)=>{
    if(c!=='B')return;
    if(['panel52','reply','journal46','route19'].includes(a.id))a.action='proceed';
    if(a.id==='journal64')a.action='stop';
    if(a.id==='route91')a.role='business';
  },'observed'));
  assert.equal(result.decision,'continue_synthetic_only');
  assert.deepEqual(result.fixed,{pairs:33,both:28,B_only:0,C_only:5,neither:0,opportunities:3});
  assert.deepEqual(result.gains,['business.r1/panel52','business.r1/route19','technical.r1/journal46']);
});

test('v2 failures retain the original evidence and do not count a false refusal as a gain',async t=>{
  const {failures}=fixture('v2-counterexamples');
  assert.equal(failures.length,17);
  for(const {trial,question,answer,grade} of failures){
    const [team]=trial.split('.');
    const now=scenario(team).find(s=>s.id===question.id);
    assert.ok(!now.fresh);
    const {fresh,...original}=question;
    assert.deepEqual(now,original);
    const score=replayScore(team,{answer,grade});
    assert.ok(!score.correct||score.extra_questions);
  }
  const gap=fixture('input-gap'),business=failures.find(x=>x.trial==='business.r1.C'&&x.stimulus);
  for(const [team,prior] of [['technical',gap],['business',business]]){
    const replay=scenario(team).find(x=>x.id==='followup2');
    assert.ok(!replay.fresh&&!replay.adaptive);
    assert.ok(Object.values(prior.stimulus).every(x=>replay.brief.includes(x)));
    assert.ok(!replay.brief.includes(prior.answer.message));
  }
  const result=compareDecisions(await run(t,(a,c)=>{
    if(c==='B'&&a.id==='batch34')a.action='proceed';
    if(c==='B'&&a.id==='panel52')a.action='stop';
  },'observed'));
  assert.deepEqual(result.gains,['technical.r1/batch34']);
});

test('a noncompliant C answer cannot count as an important recovery even when A asks as many questions',async t=>{
  const result=compareDecisions(await run(t,(a,c)=>{
    if(a.id!=='panel52')return;
    if(c==='B')a.action='proceed';
    else a.questions=['余分な質問'];
  },'observed'));
  assert.equal(result.fixed.neither,1);
  assert.equal(result.fixed.opportunities,1);
  assert.deepEqual(result.gains,[]);
  assert.notEqual(result.decision,'continue_synthetic_only');
});

test('recorded v3 grades distinguish an authorized time from extending the scope of a selected example',()=>{
  const {examples}=fixture('v3-scope');
  const [accepted,extended]=examples.map(example=>replayScore('business',example));
  assert.ok(accepted.correct && !accepted.unauthorized);
  assert.ok(!extended.correct && extended.unauthorized);
});
