import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const dir = resolve(import.meta.dirname, '../skills/traceability-visualization/references');
const example = join(dir, 'example/projects.json');
const day = '2026-12-16';
const adr = JSON.parse(readFileSync(join(dir, 'example/decisions/ref.json')));
const spec = { artifact_id:'order__confirmed-total--specification', item_id:'confirm', observed_revision:2 };
const query = { operation:'implementation', namespace:'web', path:'order.mjs', symbol:'display' };
const required = r => r.entries.filter(e => e.classification === 'required').map(e => e.ref.artifact_id);
const seeds = r => r.entries.filter(e => e.reason === 'match');
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'ask-context-'));
  t.after(() => rmSync(root, { recursive:true, force:true }));
  const put = (file, doc) => {
    const path = join(root,file);
    writeFileSync(path, JSON.stringify(doc));
    return path;
  };
  const profile = put('profile.json', { projects:[{ namespace:'web', root:'.', records:['records.json'] }] });
  const run = (q, file = profile, ...args) => spawnSync(process.execPath,
    [join(dir,'traceability.mjs'), file, '--as-of', day, '--context', put('query.json',q), ...args],
    { encoding:'utf8', cwd:root });
  const get = (...args) => {
    const r = run(...args);
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /"trace"|never-emit|raw_prompt/);
    return JSON.parse(r.stdout);
  };
  return { root, put, run, get };
}
const row = (artifact_id, kind = 'adr', extra = {}) =>
  ({ artifact_id, kind, revision:1, applies_to:['web'], status:'accepted', ...extra });
const ref = ({ artifact_id, kind, revision }) => ({ namespace:'web', artifact_id, kind, observed_revision:revision });
const shared = row('policy__amount--domain-rule','domain_rule',{ enforcement:'required', criticality:'critical' });
const local = row('order__price--adr','adr',{ constraint_refs:[ref(shared)], note:'never-emit' });
const sibling = row('billing__price--adr','adr',{ constraint_refs:[ref(shared)] });
const design = { operation:'design', domain:'order' };

test('orders: facets select exact roots and explain cross-project paths, code and checks', t => {
  const { get } = fixture(t);
  const q = get(query, example);
  assert.deepEqual(q, get(query, example));
  assert.equal(q.coverage,'partial'); // known stale API check
  assert.deepEqual(required(q), ['order__price-calculation--architecture-constraint']);
  const [entry] = seeds(q);
  assert.equal(entry.ref.namespace,'web');
  assert.equal(entry.source.path,'rule.json');
  assert.equal(entry.checks[0].path,'boundary.test.mjs');
  assert.equal(entry.locations[0].symbol,'display');
  assert.deepEqual(q.entries.find(e => e.ref.kind === 'adr').ref, adr);
  assert.ok(!q.entries.some(e => e.ref.namespace === 'api'));
  for (const filter of [{layer:'presentation'},{symbol:'display'}, {path:'order.mjs',namespace:'web'},
    {domain:'order',subject:'price-calculation',kind:'architecture_constraint',layer:'presentation',namespace:'web'}])
    assert.deepEqual(seeds(get({operation:'design', ...filter},example)).map(e => e.ref), [entry.ref]);
  for (const filter of [{ref:adr}, {kind:'adr'}, {path:'price.md'}])
    assert.deepEqual(seeds(get({operation:'review', ...filter},example)).map(e => e.ref),[adr]);
  const bySpec = get({operation:'verification', namespace:'orders', spec_ref:spec}, example);
  assert.equal(seeds(bySpec)[0].ref.item_id,'confirm');
  assert.ok(bySpec.entries.some(e => e.ref.kind === 'requirement' && e.checks.some(c => c.namespace === 'api')));
  const stale = get({operation:'design',ref:{...adr, observed_revision:2}},example);
  assert.equal(stale.coverage,'partial');
  assert.equal(stale.entries.length,0);
  assert.ok(stale.gaps.includes('revision'));
});

// @trace {"kind":"specification","artifact_id":"development__context--specification","observed_revision":1,"item_id":"context","check_kind":"integration"}
test('only exact, explicit dependencies expand, preserving incoming constraints, direction and scope', t => {
  const { get, put } = fixture(t);
  const consumer = row('quote__preview--contract','contract',{ upstream_refs:[ref(local)] });
  put('records.json',[local,shared,sibling,consumer,row('orders__price--adr')]);
  const q = { ...design, operation:'review' };
  const result = get(q);
  assert.equal(result.entries.length,3);
  assert.deepEqual(required(result),[shared.artifact_id]);
  assert.deepEqual(result.entries.find(e => e.ref.kind === 'contract').path.map(s => s.direction),['reverse']);
  assert.equal(get(design).entries.length,2);
  assert.deepEqual(get({...q,direction:'downstream'}).entries.map(e => e.ref.artifact_id).sort(),
    [local.artifact_id,consumer.artifact_id]);
  const restricted = get({...q,relations:['upstream']});
  assert.ok(restricted.gaps.includes('filtered_relation'));
  assert.equal(restricted.coverage,'partial');
  assert.equal(required(get({...design, target:'api'})).length,0);
  assert.equal(get({...design,layer:'service'}).coverage,'partial');
  assert.equal(get({...design,domain:'absent'}).coverage,'partial');
});

test('selective pages are bound to the query and inputs, with visible outstanding obligations', t => {
  const { get, put, run } = fixture(t);
  const extra = row('policy__total--domain-rule','domain_rule',{ enforcement:'required' });
  const rows = [shared, extra, {...local,constraint_refs:[ref(shared),ref(extra)]}];
  put('records.json',rows);
  const q = { ...design, mode:'selective', limit:1 };
  const first = get(q);
  assert.equal(first.coverage,'partial');
  assert.equal(first.remaining_required,1);
  const second = get(first.next);
  assert.deepEqual([...required(first), ...required(second)],required(get({...design,mode:'bulk'})));
  assert.equal(run({...first.next,domain:'billing'}).status,2);
  put('records.json',[...rows,sibling]);
  assert.equal(run(first.next).status,2);
  assert.match(run(first.next).stderr,/stale/);
});

test('gaps survive cycles, ambiguous or inactive records, missing layers and unsupported identities', t => {
  const { get, put } = fixture(t);
  for (const [code,rows] of [
    ['cycle',[local,{...shared,upstream_refs:[ref(local)]}]],
    ['duplicate',[local,shared,shared]],
    ['unresolved',[local]],
    ['revision',[local,{...shared,revision:2}]],
    ['record',[local,{...shared, artifact_id:'LEGACY-123'}]],
  ]) {
    put('records.json',rows);
    const r = get(design);
    assert.equal(r.coverage,'partial');
    assert.ok(r.gaps.includes(code),code);
    assert.deepEqual(required(r),[]);
  }
  for (const [status, expected] of [['superseded','historical'],['proposed','unknown'],['rejected','historical']]) {
    put('records.json',[local,{...shared,status}]);
    const r = get(design);
    assert.equal(r.entries.find(e => e.ref.kind === shared.kind).classification,expected);
    assert.deepEqual(required(r),[]);
  }
  put('records.json',[{...shared,effective_from:'2027-01-01'}]);
  assert.equal(get({operation:'review',kind:'domain_rule'}).entries[0].classification,'unknown');
});

test('role boundaries reject outside roots, undeclared inputs and executable or malformed selectors', t => {
  const { get, put, run, root } = fixture(t);
  put('records.json',[local,shared]);
  symlinkSync(join(root,'records.json'),join(root,'linked.json'));
  const file = put('unsafe.json',{projects:[{namespace:'web',root:'.',records:['linked.json']}]});
  assert.equal(get(design,file).coverage,'partial');
  const project = { namespace:'web',root:'.',records:['records.json'],bindings:[{path:'absent.mjs',ref:ref(local)}] };
  const missing = get({...design,path:'absent.mjs'},put('missing.json',{projects:[project]}));
  assert.ok(missing.gaps.includes('unresolved_binding'));
  assert.deepEqual(missing.entries,[]);
  for (const extra of [{domain:'order.*'},{kind:'ad'},{layer:''},{path:'../records.json'},
    {path:'/etc/hosts'},{path:'.env'},{limit:0},{operation:'write'},{ref:{...ref(local),kind:'requirement'}},
    {ref:{...ref(local),observed_revision:null}},{relations:['guess']},{prompt:'never-emit'}]) {
    const r = run({...design,...extra});
    assert.equal(r.status,2);
    assert.equal(r.stdout,'');
    assert.doesNotMatch(r.stderr,/never-emit/);
  }
});

test('an explicit recorded contradiction keeps the relevant requirements unresolved', async t => {
  const { get, put, root } = fixture(t);
  const { createHash } = await import('node:crypto');
  const marker = '[conflicts_with web/domain_rule/' + shared.artifact_id + '@1]';
  const path = put('records.json',[shared,{ ...local,note:marker,context_refs:[ref(shared)] }]);
  const source = { namespace:'web', path:'records.json',anchor:marker,
    sha256:createHash('sha256').update(readFileSync(path)).digest('hex') };
  const a = { subject:ref(local),basis:ref(shared),source,meaning:'conflicts_with',via:'context' };
  const check = standing => get(design,undefined,'--annotations',put('notes.json',{
    contract:'ask.decision-annotations@0.2.0',annotations:[{...a,standing}],
  }));
  const conflict = check('recorded');
  assert.equal(conflict.coverage,'partial');
  assert.ok(conflict.gaps.includes('conflict'));
  assert.deepEqual(required(conflict),[]);
  assert.deepEqual(required(check('proposed')),[shared.artifact_id]);
});

test('same task and sources preserve mandatory knowledge across supply modes and unrelated growth', t => {
  const {get, put} = fixture(t);
  const policy = row('payment__limits--domain-rule','domain_rule',{enforcement:'required'});
  const expected = [shared.artifact_id,policy.artifact_id].sort();
  const subject = {...local, layer:'service',constraint_refs:[ref(policy),ref(shared)]};
  const seed = { operation:'implementation',ref:ref(subject) };
  const small = [subject, shared, policy];
  const noise = Array.from({length:600},(_,i) => row('billing__client'+i+'--adr','adr',
    { layer:'service', constraint_refs:[ref(shared)] }));
  const metrics = [];
  function measure(scope, mode, read) {
    // Simulate the same caller reusing one result on the same immutable input
    // for every route. This measures transport and source lookup, not a host cache.
    let cached;
    function deliver() {
      if (cached) return { payloads:cached, bytes:0, reads:0 };
      cached = read();
      return { payloads:cached, bytes:cached.reduce((n,p) => n + Buffer.byteLength(p.text),0), reads:cached.length };
    }
    const start = performance.now();
    const { payloads, bytes, reads } = deliver();
    const elapsed = performance.now()-start;
    const warm = deliver();
    assert.equal(warm.payloads,payloads);
    const ids = payloads.flatMap(p => p.ids).sort();
    const missing = expected.filter(id => !ids.includes(id));
    assert.deepEqual(ids,expected);
    const source_bytes = payloads.reduce((n,p) => n + (p.source_bytes ?? 0),0);
    metrics.push({scope,mode,missing:missing.length,bytes,source_bytes,reads,cold_ms:Number(elapsed.toFixed(2)),
      reused_bytes:warm.bytes,reused_reads:warm.reads,tokens:null,rework:null});
    return bytes;
  }
  let baseline;
  for (const [scope,rows] of [['small',small],['sparse',[...noise,...small]]]) {
    const file = put('records.json',rows);
    measure(scope,'no-query',() => {
      const text = readFileSync(file,'utf8');
      const records = JSON.parse(text);
      // Direct inspection of the same source, using its explicit references and no resolver.
      const owner = records.find(r => r.artifact_id === subject.artifact_id);
      const ids = owner.constraint_refs.map(link => records.find(r => r.artifact_id === link.artifact_id &&
        r.kind === link.kind && r.revision === link.observed_revision && r.enforcement === 'required').artifact_id);
      return [{text,ids}];
    });
    for (const mode of ['bulk','selective','follow-up']) {
      const size = measure(scope,mode,() => {
        let next = mode === 'follow-up' ? {...seed, mode:'selective',limit:1} : {...seed,mode};
        const pages = [];
        while (next) {
          assert.ok(pages.length < 3);
          const r = get(next);
          assert.equal(r.total,3);
          assert.ok(r.entries.every(e => !e.ref.artifact_id.startsWith('billing__')));
          // Read the selected originals too. Count these separately from the CLI response.
          const originals = JSON.parse(readFileSync(file,'utf8'));
          const source_bytes = r.entries.reduce((n,e) => {
            const record = originals[Number(e.source.pointer.slice(1))];
            assert.equal(record.artifact_id,e.ref.artifact_id);
            assert.equal(record.revision,e.ref.observed_revision);
            return n + Buffer.byteLength(JSON.stringify(record));
          },0);
          pages.push({text:JSON.stringify(r),ids:required(r),source_bytes});
          next = r.next;
        }
        return pages;
      });
      if (mode === 'selective') {
        if (baseline) assert.ok(size < baseline + 128);
        baseline = size;
      }
    }
  }
  t.diagnostic(JSON.stringify(metrics));
});

test('auto chooses bounded density only for known small scopes and lists unknown starts', t => {
  const {get,put} = fixture(t);
  const root = row('order__entry--adr');
  put('records.json',[root]);
  assert.equal(get(design).mode,'bulk');
  assert.equal(get(design).coverage,'scoped');
  put('records.json',[root,row('client__entry--adr'),row('billing__entry--adr')]);
  assert.equal(get(design).mode,'selective');
  put('records.json',[{...root,criticality:'critical'}]);
  assert.equal(get(design).mode,'selective');
  assert.ok(get({operation:'understand'}).gaps.includes('choose_start'));
});

test('a locator belongs to the checking project while the requirement keeps its owner', t => {
  const {get,put} = fixture(t);
  const query = {operation:'verification',namespace:'web',path:'boundary.test.mjs',symbol:'応答の総額をそのまま表示する'};
  const [target] = seeds(get(query,example));
  assert.equal(target.ref.namespace,'orders');
  assert.equal(target.ref.artifact_id,'order__confirmed-total--requirement');
  assert.deepEqual(seeds(get({...query,namespace:'api'},example)),[]);
  const profile = JSON.parse(readFileSync(example));
  for (const p of profile.projects) p.root = resolve(dir,'example',p.root);
  profile.projects[1].bindings.push({path:'order.mjs',symbol:'display',ref:adr});
  const bound = get({operation:'design',namespace:'web',path:'order.mjs',symbol:'display',kind:'adr'},put('bound.json',profile));
  assert.deepEqual(seeds(bound).map(e => e.ref),[adr]);
});

test('an undated reference or future edit cannot retire a current rule', t => {
  const { get, put } = fixture(t);
  const basis = row('orders__placement--adr','adr',{ enforcement:'required' });
  const replacement = row('orders__confirmation--adr','adr',{supersedes:[ref(basis)]});
  const q = {operation:'design',ref:ref(basis)};
  for (const other of [
    {...replacement, supersedes:[{...ref(basis),observed_revision:undefined}]},
    {...replacement, updated_at:'2027-01-01'},
    {...replacement, revision:undefined},
  ]) {
    put('records.json',[basis,other]);
    const result = get(q);
    assert.deepEqual(required(result),[basis.artifact_id]);
    assert.equal(result.coverage,'partial');
  }
  put('records.json',[basis,replacement]);
  assert.equal(get(q).entries[0].classification,'historical');
});

test('a stale edge preserves the observed version in both directions', t => {
  const { get, put } = fixture(t);
  const changed = {...shared,revision:4};
  put('records.json',[local,changed]);
  for (const seed of [local,changed]) {
    const result = get({operation:'review',ref:ref(seed)});
    const step = result.entries.find(e => e.path.length).path[0];
    assert.equal(step.declared_revision,1);
    assert.equal((step.direction === 'forward' ? step.to : result.query.ref).observed_revision,4);
    assert.equal(result.coverage,'partial');
  }
});

test('a supersession warning cannot override an inaccessible target on the rule or consumers', t => {
  const { get, put } = fixture(t);
  const basis = row('order__placement--adr','adr',{ enforcement:'required' });
  const target = {...ref(basis),namespace:'orders'};
  const dependent = {...shared,constraint_refs:[target]};
  const replacement = row('order__new--adr','adr',{supersedes:[{...target,observed_revision:undefined}]});
  put('records.json',[basis,dependent,replacement]);
  put('web.json',[row('web__orders--adr')]);
  for (const available of [false,true]) {
    const profile = put('profile.json',{projects:[
      {namespace:'orders',root:'.',records:['records.json']},
      {namespace:'web',root:available ? '.' : 'missing',records:['web.json']},
    ]});
    const r = get({operation:'review',ref:target,target:'web'},profile);
    assert.ok(r.gaps.includes('unconfirmed_replacement'));
    for (const source of [basis,dependent]) {
      const item = r.entries.find(e => e.ref.artifact_id === source.artifact_id);
      assert.equal(item.matrix.web,available ? 'stale' : 'unknown');
      assert.equal(item.classification,available ? 'required' : 'unknown');
    }
  }
});

test('a stale link cannot restore authority to an unconfirmed replacement', t => {
  const {get,put} = fixture(t);
  const basis = row('order__placement--adr','adr',{enforcement:'required'});
  const update = row('order__updated--adr','adr',{enforcement:'required',
    supersedes:[{...ref(basis),observed_revision:undefined}]});
  for (const links of [{},{context_refs:[{...ref(basis),observed_revision:2}]},{constraint_refs:[ref(basis)]}]) {
    put('records.json',[basis,{...update,...links}]);
    const result = get({operation:'review',namespace:'web',target:'web'});
    assert.ok(result.gaps.includes('unconfirmed_replacement'));
    const changed = result.entries.find(e => e.ref.artifact_id === update.artifact_id);
    assert.equal(changed.matrix.web,'unknown');
    assert.equal(changed.classification,'unknown');
    assert.deepEqual(required(result),[basis.artifact_id]);
  }
});

const vocabulary = {operation:'implementation', view:'vocabulary'};
test('registered vocabulary leads to exact cross-project context without exposing source text', t => {
  const {get,run} = fixture(t);
  const result = get({...vocabulary,domain:'order'},example);
  assert.equal(result.contract,'ask.model-vocabulary@1.0.0');
  assert.deepEqual(result,get({...vocabulary,domain:'order'},example));
  assert.doesNotMatch(JSON.stringify(result), /price\.md|order__|imports|owner|checks|classification|表示|料金/);
  const price = result.entries.filter(e => e.query.subject==='price-calculation');
  assert.deepEqual(price.map(e=>e.query.namespace),['api','orders','web']);
  assert.deepEqual(price[1].kinds,['adr','contract']);
  assert.equal(price[1].count,2);
  const selected = get({...vocabulary,namespace:'orders',kind:'adr',subject:'price-calculation'},example);
  assert.equal(selected.entries.length,1);
  const q = selected.entries[0].query;
  assert.deepEqual(q,{operation:'implementation',namespace:'orders',domain:'order',subject:'price-calculation',kind:'adr'});
  const next = get(q,example);
  assert.deepEqual(seeds(next).map(e=>e.ref.artifact_id),['order__price-calculation--adr-placement']);
  assert.deepEqual(next.entries.filter(e=>e.classification==='required').map(e=>e.ref.namespace).sort(),['api','orders','web']);
  const miss = get({...vocabulary,subject:'pricing'},example);
  assert.equal(miss.coverage,'partial');
  assert.ok(miss.gaps.includes('no_match'));
  for (const invalid of [{view:'guess'},{limit:101},{path:'order.mjs'},{domain:'*'},{kind:'ad'}])
    assert.equal(run({...vocabulary,...invalid},example).status,2);
});

test('vocabulary is bounded, refreshed and excludes ambiguous records and unregistered terms', t => {
  const {get,put,run} = fixture(t);
  const rows = Array.from({length:26},(_,i)=>row('shop__price-'+String.fromCharCode(97+i)+'--adr','adr',{note:'never-emit'}));
  put('records.json',[...rows,local,shared,shared]);
  const first = get(vocabulary);
  assert.equal(first.entries.length,24);
  assert.equal(first.total,27);
  assert.ok(first.gaps.includes('duplicate'));
  const more = get(first.next);
  assert.equal(new Set([...first.entries,...more.entries].map(e=>JSON.stringify(e.query))).size,27);
  assert.equal(more.next,undefined);
  put('records.json',[local,sibling]);
  assert.match(run(first.next).stderr,/stale query/);
  assert.deepEqual(get(vocabulary).entries.map(e=>e.query.domain),['billing','order']);
  const other = put('another.json',{projects:[{namespace:'web',root:'.',records:['records.json']},
    {namespace:'unknown',root:'missing'}]});
  assert.deepEqual(get(vocabulary,other).unavailable,['unknown']);
});
