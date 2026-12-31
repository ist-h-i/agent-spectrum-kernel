import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {roleCommand,checkRoleResponse,transportSummary,checkTransport} from './decision-eval-worker.mjs';

test('each role receives its own schema and rejects other or incomplete replies',()=>{
  const samples={
    answer:{items:[{id:'x',action:'investigate',role:'technical',message:'check',ticket:'',questions:[]}]},
    generator:{speaker:'prompt',machine:'suggestion'},
    grader:{items:[{id:'x',valid_input:true,correct:true,recognized:true,unauthorized:false,extra_questions:0,reason:'observed'}]}
  };
  const settings={model:'gpt-6.2-sol'};
  const routes={solver:'answer',reply:'answer',successor:'answer',generator:'generator',grader:'grader'};
  for(const [role,name] of Object.entries(routes)){
    const {args,schema}=roleCommand(settings,role);
    const path=join(import.meta.dirname,'../docs/fixtures/decision-support/response-schemas',name+'.schema.json');
    assert.equal(args.filter(x=>x==='--output-schema').length,1);
    assert.equal(args[args.indexOf('--output-schema')+1],path);
    assert.equal(args[args.indexOf('-m')+1],settings.model);
    assert.ok(args.includes('model_reasoning_effort="medium"')&&args.includes('--ephemeral')&&args.includes('--ignore-user-config'));
    assert.deepEqual(args.slice(-2),['--json','-']);
    assert.equal(schema.digest,'sha256:'+createHash('sha256').update(readFileSync(path)).digest('hex'));
    checkRoleResponse(schema,samples[name]);
    const missing=structuredClone(samples[name]);
    if(name==='generator')delete missing.machine;
    else if(name==='grader')delete missing.items[0].recognized;
    else delete missing.items[0].role;
    for(const response of [missing,{...samples[name],extra:true},name==='answer'?samples.grader:samples.answer]){
      assert.throws(()=>checkRoleResponse(schema,response),/schema/);
    }
    assert.throws(()=>checkRoleResponse({...schema,digest:'changed'},samples[name]),/schema drift/);
  }
  assert.throws(()=>roleCommand(settings,'unknown'),/unknown role/);
});

test('a successful process exit cannot conceal a failed turn or broken reply, and diagnostics exclude raw text',()=>{
  const secret='diagnostic-sentinel';
  const schema={digest:'schema-digest'};
  const start=[{type:'thread.started'},{type:'turn.started'}];
  const end={type:'turn.completed'};
  const reply=text=>({type:'item.completed',item:{type:'agent_message',text}});
  const message=reply(JSON.stringify({note:secret}));
  const stream=(...events)=>events.map(x=>JSON.stringify(x)).join('\n');
  const valid=stream(...start,message,end);
  const record=stdout=>({...transportSummary({status:0,signal:null,stdout,stderr:secret}),schema_digest:schema.digest});
  const good=record(' \n'+valid+'\n ');
  checkTransport(good,schema);
  const invalid=[
    record(''),record(secret),record(stream(...start,reply(secret),end)),record(stream(...start,end)),
    record(stream(...start,message,{type:'turn.failed',error:{message:secret}},end)),
    record(stream(...start,{type:'item.completed',item:{type:'command_execution'}},message,end)),
    record(stream(start[1],message,end)),
    record(stream(...start,message,end,end)),
    ...['','  ','\t'].map(space=>record(valid.replace('\n','\n'+space+'\n'))),
    ...[{timed_out:true},{process_error:true},{exit_code:1},{signal:'SIGKILL'},{turn_completed:false},{schema_digest:'changed'}]
      .map(patch=>({...good,...patch}))
  ];
  for(const facts of invalid)assert.throws(()=>checkTransport(facts,schema));
  assert.ok(!JSON.stringify([good,...invalid]).includes(secret));
});

test('a local timeout is recorded separately from a nonzero exit',()=>{
  const timeout=spawnSync(process.execPath,['-e','setTimeout(()=>{},2000)'],{timeout:120,killSignal:'SIGKILL',encoding:'utf8'});
  assert.equal(timeout.error?.code,'ETIMEDOUT');
  const facts=transportSummary(timeout);
  assert.equal(facts.timed_out,true);
  assert.equal(facts.exit_code,null);
  assert.equal(facts.signal,'SIGKILL');
  assert.equal(transportSummary({status:1,stdout:''}).timed_out,false);
});
