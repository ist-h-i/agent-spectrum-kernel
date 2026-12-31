import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { productHistory } from './product-history.mjs';
import { productSupport } from './product-support.mjs';
import { supportHtml } from './product-support-view.mjs';

const folder = new URL('../docs/fixtures/decision-support/',import.meta.url);
const fixture = name => JSON.parse(readFileSync(new URL(name+'.json',folder)));
const as_of = '2027-01-30', allow = ['orders','catalog','settlement','shipping'];
const input = fixture('snapshots');
const history = productHistory(input,{as_of,allow});
const example = (plans=fixture('plans'))=>productSupport(history,plans).products;

test('different causes require different interventions; two reassessments retain recorded decisions',()=>{
  const [orders,settlement,catalog,shipping] = example();
  assert.equal(orders.series.at(-1).waiting,settlement.series.at(-1).waiting);
  assert.deepEqual(orders.actions,['hold']);
  assert.deepEqual(orders.paused,['specialist']);
  const noWithdrawal=fixture('plans');
  noWithdrawal.reviews=noWithdrawal.reviews.filter(r=>r.decision!=='withdraw');
  assert.deepEqual(example(noWithdrawal)[0].actions,['specialist']);
  assert.deepEqual(settlement.actions,['customer']);
  assert.equal(settlement.reviews[0].comparable,false); // Usage has not been measured.
  assert.deepEqual(orders.reviews.map(r=>r.recorded_decision),['adjust','withdraw']);
  assert.deepEqual(orders.reviews[0].waiting,[1,1]);
  assert.deepEqual(orders.reviews[0].ready,[7,8]);
  assert.deepEqual(catalog.actions,['staff']);
  assert.equal(catalog.shortfall,8);
  assert.equal(catalog.available,16);
  assert.equal(catalog.specialty,'data');
  assert.equal(shipping.available,12);
  assert.deepEqual(shipping.actions,['loan']);
  assert.equal(shipping.loan.return_by,'2027-02-09');
});

test('incomplete or incomparable observations block staffing, loan and causal conclusions',()=>{
  for (const adjust of [p=>p.capacity.duty=null,p=>p.history.at(-1).ready=null,p=>p.alternate=null,p=>delete p.backup_ref,
    p=>p.history.at(-1).source_revision++,p=>p.history.at(-1).unit='hours',p=>p.recall=null,p=>p.return_by='2027-01-29']) {
    const plans=fixture('plans');
    adjust(plans.plans[3]);
    const result=example(plans)[3];
    assert.equal(result.loan,null);
    assert.deepEqual(result.actions,['hold']);
    assert.ok(result.gaps.length);
  }
  const plans=fixture('plans');
  plans.plans[0].history[1].period_days=20;
  plans.plans[1].capacity.days=0;
  plans.plans[2].history[0].ready=26;
  const [orders,settlement,catalog]=example(plans);
  assert.equal(orders.reviews[0].comparable,true);
  assert.equal(orders.reviews[1].comparable,false);
  assert.equal(orders.reviews[0].recorded_decision,'adjust');
  assert.equal(settlement.actions.includes('staff'),false);
  assert.equal(catalog.actions.includes('staff'),false);
});

test('apply scope before serialization, drop unknown personal fields, reject non-synthetic input',()=>{
  const s=fixture('snapshots'), p=fixture('plans');
  s.products[1].snapshots[0].topics[0].topic_id='outside-id';
  s.products[0].snapshots[0].change.author='sensitive-name';
  p.plans[0].notes='<script>customer-name</script>';
  p.plans[1].specialty='outside-field';
  const local=productHistory(s,{as_of,allow:['orders']}), report=productSupport(local,p);
  const rendered=supportHtml(report);
  for (const output of [JSON.stringify(local),JSON.stringify(report),rendered]) {
    assert.doesNotMatch(output,/outside-id|outside-field|sensitive-name|customer-name|settlement|shipping/);
  }
  assert.match(rendered,/default-src 'none'/);
  assert.match(rendered,/架空/);
  assert.equal(report.rollout_authorized,false);
  assert.throws(()=>productHistory(s,{as_of,allow:[]}));
  assert.throws(()=>productHistory({...s,evidence_kind:'observed'},{as_of,allow}));
  assert.throws(()=>productSupport(local,{...p,evidence_kind:'observed'}));
});

test('later planning data cannot become an earlier lending decision',()=>{
  const previous = productHistory(input,{as_of:'2027-01-20',allow:['shipping']});
  const [shipping] = productSupport(previous,fixture('plans')).products;
  assert.equal(shipping.available,null);
  assert.equal(shipping.specialty,'unknown');
  assert.deepEqual(shipping.actions,['hold']);
  assert.equal(shipping.loan,null);
});

test('CLI protects previous local results and refuses implicit scope',t=>{
  const dir=mkdtempSync(join(tmpdir(),'ask-product-example-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const args=['scripts/product-support.mjs','docs/fixtures/decision-support/snapshots.json',
    'docs/fixtures/decision-support/plans.json','--as-of',as_of,'--html','--out',join(dir,'report.html')];
  const run = a => spawnSync(process.execPath,a,{cwd:new URL('..',import.meta.url)});
  assert.notEqual(run(args).status,0);
  args.push('--allow','orders');
  execFileSync(process.execPath,args,{cwd:new URL('..',import.meta.url)});
  const original=readFileSync(join(dir,'report.html'));
  assert.notEqual(run([...args.slice(0,-1),'catalog']).status,0);
  assert.deepEqual(readFileSync(join(dir,'report.html')),original);
});

test('a lost open topic remains unknown across empty, unavailable and absent periods, until resolved',()=>{
  for(const kind of ['empty','unavailable','absent']) {
    const data=fixture('snapshots');
    const rows=data.products[3].snapshots;
    const item={topic_id:'deferred-help',revision:1,state:'waiting',reason_code:'customer',blocks:['work']};
    rows[0].topics.push(item);
    if(kind==='unavailable')rows[1].topics=null;
    if(kind==='absent')rows.splice(1,1);
    const build=()=>productSupport(productHistory(data,{as_of,allow:['shipping']}),fixture('plans'));
    const report=build(), product=report.products[0], latest=product.series.at(-1);
    assert.equal(latest.waiting,null);
    assert.equal(latest.blocked_work,null);
    assert.deepEqual(latest.changes.unobserved,[item.topic_id]);
    assert.equal(product.loan,null);
    assert.match(supportHtml(report),/未決事項の状況を確認できません/);
    rows.at(-1).topics.push({...item,revision:2,state:'withdrawn',blocks:[]});
    assert.deepEqual(build().products[0].actions,['loan']);
  }
});

test('a staff proposal exposes work trends and net capacity calculations without double deductions',()=>{
  const report=productSupport(history,fixture('plans')), product=report.products[2];
  assert.deepEqual(product.demand.map(row=>row.ready),[10,18,24]);
  assert.equal(product.capacity.days,22);
  assert.equal(product.capacity.deductions,6);
  const text=supportHtml(report).replace(/<[^>]+>/g,'');
  assert.match(text,/22人日 − 6人日 ＝ 16人日/);
  assert.match(text,/控除済み/);
  assert.match(text,/着手可能 18人日/);
});

test('later reporting dates cannot reuse old customer or specialist queues as current support advice',()=>{
  const stale=productSupport(productHistory(input,{as_of:'2027-04-01',allow}),fixture('plans'));
  assert.ok(stale.products.every(p=>!p.fresh&&p.actions.join()==='hold'));
  assert.deepEqual(stale.products[0].reviews.map(r=>r.ready),[[7,8],[8,9]]);
  assert.match(supportHtml(stale),/2027-01-30 の根拠/);
  assert.match(supportHtml(productSupport(history,fixture('plans'))),/同日撤回済み<br>副作用の候補　当番の不足/);
  const corrected=fixture('snapshots'), rows=corrected.products[0].snapshots;
  rows.push({...rows[1],revision:2,recorded_on:'2027-01-29',topics:[...rows[1].topics,
    {topic_id:'late',state:'waiting',revision:1,blocks:[]}]});
  const [p]=productSupport(productHistory(corrected,{as_of,allow:['orders']}),fixture('plans')).products;
  assert.equal(p.series[1].waiting,2);
  assert.deepEqual(p.reviews[0].waiting,[1,null]);
  assert.deepEqual(p.reviews[0].ready,[7,null]);
  // A correction to earlier carry-over can also affect both ends of a later comparison.
  rows.pop();
  const joined='2027-01-01';
  corrected.periods.unshift(joined);
  corrected.products[0].joined=joined;
  const early={...rows[0],as_of:joined,recorded_on:joined,topics:[{topic_id:'carry',revision:1,state:'waiting',blocks:['save']}]};
  rows.push(early,{...early,recorded_on:'2027-01-29',revision:2,topics:[]});
  for (const scope of ['web','mobile']) {
    rows.at(-1).scope=scope;
    const [changed]=productSupport(productHistory(corrected,{as_of,allow:['orders']}),fixture('plans')).products;
    assert.equal(changed.reviews[0].comparable,false);
    assert.deepEqual(changed.reviews[0].waiting,[null,null]);
    assert.deepEqual(changed.reviews[0].ready,[null,null]);
    assert.equal(changed.reviews[1].comparable,true);
  }
});

test('a selected intervention is visible before review without future results or a fictional hold',()=>{
  const plans=fixture('plans');
  const earlier=productHistory(input,{as_of:'2027-01-20',allow:['orders']});
  const early=productSupport(earlier,plans);
  assert.match(supportHtml(early),/choice-orders@2/);
  assert.doesNotMatch(JSON.stringify(early),/review-orders@2|withdraw|duty_gap/);
  for (const key of ['effect','decision','review_ref']) delete plans.reviews[1][key];
  const report=productSupport(history,plans);
  assert.equal(report.products[0].reviews[1].recorded_decision,null);
  assert.deepEqual(report.products[0].paused,[]);
  assert.match(supportHtml(report),/見直し結果は未記録/);
});

test('withdrawals remain visible even when an interval is incomparable or a plan is missing',()=>{
  const plan=fixture('plans');
  plan.plans[0].history[1].period_days=20;
  const report=productSupport(history,plan),review=report.products[0].reviews[1];
  assert.equal(review.comparable,false);
  assert.equal(review.recorded_decision,'withdraw');
  const html=supportHtml(report);
  assert.equal(html.match(/同日撤回済み/g).length,2);
  assert.match(html,/記録された判断　撤回/);
  plan.plans=[];
  const absent=productSupport(history,plan);
  assert.ok(absent.products.every(p=>p.actions.join()==='hold'));
  assert.deepEqual(absent.products[0].paused,['specialist']);
  const unsafe=fixture('snapshots');
  unsafe.products[0].snapshots[0].change.ref='demo-name@example.invalid';
  assert.throws(()=>productHistory(unsafe,{as_of,allow}),/opaque/);
});

test('unconfirmed approval, pending reflection or blocked work cannot vanish into spare capacity',()=>{
  for (const decision of [null,{decision:'waiting',implementation:'implemented',reflection:'held'},
    {decision:'decided',reflection:'proposed'},{decision:'decided',reflection:'reflected'}]){
    const data=fixture('snapshots'),rows=data.products[3].snapshots;
    const item={topic_id:'ship-review',revision:1,state:'decided',blocks:decision?.reflection==='reflected'?['work']:[]};
    rows[1].topics=[item];
    if(decision)rows[1].decisions=[{...decision,topic_id:item.topic_id,revision:1,evidence_ref:'decision:ship@1'}];
    const [p]=productSupport(productHistory(data,{as_of,allow:['shipping']}),fixture('plans')).products;
    assert.equal(p.loan,null);
    assert.deepEqual(p.series.at(-1).changes.unobserved,[item.topic_id]);
  }
});

test('a separate customer wait is not the reason that an internal investigation blocks saving',()=>{
  const s=fixture('snapshots');
  s.products[3].snapshots.at(-1).topics=[
    {topic_id:'check',revision:1,state:'investigating',reason_code:'internal',blocks:['save']},
    {topic_id:'reply',revision:1,state:'waiting',reason_code:'customer',blocks:[],ready_on:'2027-01-10'}];
  const report=productSupport(productHistory(s,{as_of,allow:['shipping']}),fixture('plans'));
  const summary=supportHtml(report).split('</article>')[0].replace(/<[^>]+>/g,'');
  assert.match(summary,/顧客回答 20日/);
  assert.match(summary,/停止作業 1件.*社内判断・調査中.*保存/);
});

test('missing or contradictory evidence cannot turn a stopped deliverable into spare capacity',()=>{
  const data=fixture('snapshots'),[,before,now]=data.products[3].snapshots;
  const current=()=>productSupport(productHistory(data,{as_of,allow:['shipping']}),fixture('plans')).products[0];
  const topic={topic_id:'shipping-rule',revision:1,state:'waiting',blocks:['ship']};
  before.topics=[topic];
  now.topics=[{...topic,state:'withdrawn',blocks:[]}];
  assert.throws(current,/revision conflict/);
  now.topics=[{topic_id:topic.topic_id,revision:2,state:'decided'}];
  const decision={topic_id:topic.topic_id,revision:2,decision:'decided',reflection:'reflected',implementation:'implemented',
    disposition:'adopted',evidence_ref:'approval-1'};
  now.decisions=[decision];
  assert.equal(current().series.at(-1).blocked_work,null);
  assert.equal(current().loan,null);
  now.topics[0].blocks=[];
  for (const limits of [{effective_until:as_of},{effective_from:'2027-02-01'}]) {
    now.decisions=[{...decision,...limits}];
    const p=current();
    assert.equal(p.series.at(-1).topics[0].stage,'approval_unknown');
    assert.equal(p.loan,null);
  }
  before.topics=[{...now.topics[0],review_on:as_of}];
  before.decisions=[decision];
  now.topics=[]; now.decisions=[];
  assert.deepEqual(current().series.at(-1).changes.unobserved,[topic.topic_id]);
  assert.equal(current().loan,null);
});

test('a withdrawal warning uses the report date even when the latest snapshot is older',()=>{
  const plans=fixture('plans');
  const reference=productHistory(input,{as_of:'2027-01-31',allow:['orders']});
  const order=plans.plans[0];
  order.as_of=reference.as_of;
  function view(){return supportHtml(productSupport(reference,plans));}
  assert.doesNotMatch(view(),/同日撤回済み/);
  plans.reviews[1].to=reference.as_of;
  assert.equal(view().match(/同日撤回済み/g).length,2);
});

test('the last known expiry and blocked work cannot be erased by a gap on the same revision',()=>{
  const s=fixture('snapshots'), [start,middle,end]=s.products[3].snapshots;
  const report=()=>productSupport(productHistory(s,{as_of,allow:['shipping']}),fixture('plans')).products[0];
  const topic={topic_id:'cutover',revision:1,state:'decided',blocks:[]};
  const decision={topic_id:'cutover',revision:1,decision:'decided',reflection:'reflected',evidence_ref:'choice@1'};
  middle.topics=[topic]; middle.decisions=[{...decision,effective_until:as_of}];
  assert.equal(report().loan,null);
  end.topics=[topic]; end.decisions=[decision];
  assert.throws(report,/selection revision conflict/);
  start.topics=[{...topic,blocks:['cutover']}]; start.decisions=[decision];
  middle.topics=[{...topic,blocks:null}]; middle.decisions=[decision];
  assert.throws(report,/topic revision conflict/);
});

test('the same shortfall can warrant revisiting scope, while missing usage cannot prove a case for staffing',()=>{
  const s=fixture('snapshots'), plans=fixture('plans');
  const report=()=>productSupport(productHistory(s,{as_of,allow:['catalog']}),plans).products[0];
  const context=s.products[2].snapshots.at(-1).operation;
  assert.deepEqual(report().actions,['staff']);
  Object.assign(context,{phase:'retiring',impact:'operations',remaining_days:5});
  assert.equal(report().shortfall,8);
  assert.deepEqual(report().actions,['hold']); // The existing scope review is still on hold.
  plans.reviews=plans.reviews.filter(r=>r.action!=='scope');
  assert.deepEqual(report().actions,['scope']);
  delete context.usage_ref;
  assert.deepEqual(report().actions,['hold']);
  assert.ok(report().gaps.includes('usage'));
});

test('no loan on mixed periods or after withdrawal, no review without an actual selection',()=>{
  const p=fixture('plans'), shipping=p.plans[3];
  shipping.capacity.period_days=20;
  assert.equal(example(p)[3].loan,null);
  shipping.capacity.period_days=10;
  const review={...p.reviews[1],product_id:'shipping',action:'loan',selection_ref:'choice-ship@1',review_ref:'review-ship@1'};
  p.reviews.push(review);
  const item=example(p)[3];
  assert.equal(item.loan,null);
  assert.deepEqual(item.actions,['hold']);
  delete review.selection_ref;
  assert.throws(()=>example(p),/selection/);
});
