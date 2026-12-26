import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { explore } from '../skills/test-first-verification/references/state-space.mjs';

const refs = resolve(import.meta.dirname, '../skills/test-first-verification/references');
const invoke = (cwd, file, ...args) =>
  spawnSync(process.execPath, [file, ...args], { cwd, encoding: 'utf8', timeout: 10_000 });

test('the shortest violation includes the initial state and every responsible transition', () => {
  const model = {
    initial: { n: 0 },
    invariant: ({ n }) => n < 3,
    next: ({ n }) => [1, 2].map(delta => ({ action: '+' + delta, owner: 'counter', to: { n: n + delta } })),
  };
  const failure = explore(model);
  assert.equal(failure.status, 'counterexample');
  assert.deepEqual(failure.trace, [
    { state: { n: 0 } },
    { state: { n: 1 }, action: '+1', owner: 'counter' },
    { state: { n: 3 }, action: '+2', owner: 'counter' },
  ]);
  assert.deepEqual(explore({ ...model, initial: { n: 4 } }).trace, [{ state: { n: 4 } }]);
  assert.equal(explore(model, { maxStates: 2 }).status, 'inconclusive');
  assert.equal(explore(model, { maxTransitions: 1 }).status, 'inconclusive');
});

test('cycles, malformed state and missing evidence cannot silently change the claim', () => {
  const model = {
    initial: { x: 1, y: true },
    invariant: () => true,
    next: () => [{ owner: 'store', action: 'retry', to: { y: true, x: 1 } }],
  };
  const result = explore(model, { maxStates: 1, maxTransitions: 1 });
  assert.equal(result.status, 'exhausted');
  assert.equal(result.states, 1);
  assert.equal(result.transitions, 1);
  for (const initial of [{ x: NaN }, { x: undefined }, { x: {} }, [], new Date()]) {
    assert.throws(() => explore({ ...model, initial }));
  }
  assert.throws(() => explore({ ...model, invariant: () => undefined }));
  assert.throws(() => explore({ ...model, next: () => [{ to: { x: 1 } }] }));
  assert.throws(() => explore({ ...model, next: state => { state.x++; return []; } }));
  assert.throws(() => explore(model, { maxStates: 0 }));
});

function project(t) {
  const root = mkdtempSync(join(tmpdir(), 'ask-runtime-check-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(refs, root, { recursive: true });
  const cwd = join(root, 'last-seat');
  const tool = (...args) => invoke(cwd, join(refs, 'runtime-check.mjs'), ...args);
  const write = (file, data) => writeFileSync(join(cwd, file), data);
  const read = file => readFileSync(join(cwd, file), 'utf8');
  const prepare = () => {
    const prepared = tool('prepare', 'acceptance.json');
    assert.equal(prepared.status, 0, prepared.stderr);
    write('probe.json', prepared.stdout);
  };
  const run = () => tool('run', 'probe.json');
  return { cwd, tool, write, read, prepare, run };
}

test('C: replay the split design counterexample at the CLI boundary, then verify the guarded design', t => {
  const { cwd, read, write, prepare, run } = project(t);
  const split = invoke(cwd, 'model.mjs', 'split');
  assert.equal(split.status, 1, split.stderr);
  assert.match(split.stdout, /reservation__last-seat--specification@2#no-overbooking/);
  assert.match(split.stdout, /A.*read.*→.*B.*read.*→.*A.*commit.*→.*B.*commit/s);
  assert.match(split.stdout, /booking\.mjs/);
  const guarded = invoke(cwd, 'model.mjs');
  assert.equal(guarded.status, 0, guarded.stderr);
  assert.match(guarded.stdout, /exhausted/);
  assert.equal(invoke(cwd, 'model.mjs', 'typo').status, 2);

  prepare();
  const success = run();
  assert.equal(success.status, 0, success.stderr);
  assert.deepEqual(JSON.parse(success.stdout).passed, ['race', 'serial']);
  const cli = read('booking.mjs');
  write('booking.mjs', cli.replace('if (seats > 0)', 'if (true)'));
  const stale = run();
  assert.equal(stale.status, 2);
  assert.match(stale.stderr, /stale/);
  prepare(); // deliberate mutation, identical independently approved expectations
  const broken = run();
  assert.equal(broken.status, 1, broken.stderr);
  assert.match(broken.stderr, /race/);
  write('booking.mjs', cli);
  prepare();
  assert.equal(run().status, 0);
  write('model.mjs', read('model.mjs') + '\n');
  assert.equal(run().status, 2);
});

test('drift, unsupported commands and incomplete or unavailable checks never pass', t => {
  const { cwd, read, write, prepare, run, tool } = project(t);
  const recipe = JSON.parse(read('acceptance.json'));
  prepare();
  write('acceptance.json', JSON.stringify({ ...recipe, cases: [] }));
  assert.equal(run().status, 2);
  assert.equal(tool('prepare', 'acceptance.json').status, 2);
  write('acceptance.json', JSON.stringify({ ...recipe, args: ['--offline'] }));
  assert.equal(tool('prepare', 'acceptance.json').status, 2, 'do not silently ignore launch options');
  symlinkSync(join(cwd, 'booking.mjs'), join(cwd, 'alias.mjs'));
  for (const entry of ['alias.mjs', '../booking.mjs', '/tmp/app.mjs', 'missing.mjs', '--eval', 'x.sh']) {
    write('acceptance.json', JSON.stringify({ ...recipe, entry }));
    assert.equal(tool('prepare', 'acceptance.json').status, 2, entry);
  }
  write('acceptance.json', JSON.stringify(recipe));
  write('booking.mjs', 'console.log("not valid JSON")');
  prepare();
  assert.equal(run().status, 1);
  write('booking.mjs', 'process.exit(1)');
  prepare();
  assert.equal(run().status, 1);
  rmSync(join(cwd, 'booking.mjs'));
  assert.equal(run().status, 2);
});

test('the local probe creates no ambient credential or filesystem dependency', t => {
  const { cwd, read, write, prepare } = project(t);
  const recipe = JSON.parse(read('acceptance.json'));
  recipe.cases = [{
    name: 'isolation', input: null,
    expected: { inherited: false, write: false, child: false, projectRead: false },
  }];
  write('acceptance.json', JSON.stringify(recipe));
  write('booking.mjs', `
    console.log(JSON.stringify({
      inherited: Object.hasOwn(process.env, 'ASK_TEST_SENTINEL'),
      write: process.permission.has('fs.write', process.cwd()),
      child: process.permission.has('child'),
      projectRead: process.permission.has('fs.read', ${JSON.stringify(join(cwd, 'acceptance.json'))}),
    }));
  `);
  prepare();
  const result = spawnSync(process.execPath, [join(refs, 'runtime-check.mjs'), 'run', 'probe.json'], {
    cwd, env: { ...process.env, ASK_TEST_SENTINEL: 'test' }, encoding: 'utf8', timeout: 10_000,
  });
  assert.equal(result.status, 0, result.stderr);
});

test('C: unsafe numeric identifiers cannot round into a passing comparison', t => {
  const { read, write, prepare, run, tool } = project(t);
  const recipe = JSON.parse(read('acceptance.json'));
  const raw = (input, expected) => JSON.stringify({ ...recipe, cases: [{ name: 'id', input, expected }] })
    .replaceAll('"unsafe"', '9007199254740993');
  write('booking.mjs', 'console.log("9007199254740992")');
  for (const pair of [[null, 'unsafe'], ['unsafe', 1]]) {
    write('acceptance.json', raw(...pair));
    assert.equal(tool('prepare', 'acceptance.json').status, 2);
  }
  write('acceptance.json', raw(null, '9007199254740993'));
  prepare();
  assert.notEqual(run().status, 0);
  write('booking.mjs', 'console.log(JSON.stringify("9007199254740993"))');
  prepare();
  assert.equal(run().status, 0);
});

test('A → C: reuse a project probe for a library behind an in-process HTTP handler', t => {
  const { cwd, write, read, prepare, run } = project(t);
  for (const name of ['once.mjs', 'batch.mjs']) {
    cpSync(resolve(refs, '../../grill-design/references', name), join(cwd, name));
  }
  // A local application fixture. No network listener, connection or external store.
  write('endpoint.mjs', `
    import { once } from './once.mjs';
    import { batch } from './batch.mjs';
    export async function quote(request, read) {
      const { ids } = await request.json();
      return Response.json({ prices: once(ids, keys => batch(keys, read)) });
    }
  `);
  write('probe-entry.mjs', `
    import { readFileSync } from 'node:fs';
    import { quote } from './endpoint.mjs';
    const request = new Request('https://example.invalid/quote', { method: 'POST', body: readFileSync(0, 'utf8') });
    const data = new Map([['A', 7], ['B', 0]]);
    const calls = [];
    const response = await quote(request, keys => {
      calls.push(keys);
      return keys.map(key => data.get(key) ?? null);
    });
    console.log(JSON.stringify({ status: response.status, result: await response.json(), calls }));
  `);
  write('acceptance.json', JSON.stringify({
    spec: 'quote-read', entry: 'probe-entry.mjs', sources: ['once.mjs', 'batch.mjs', 'endpoint.mjs'],
    cases: [
      { name: 'six-lines', input: { ids: ['A', 'B', 'A', 'X', 'A', 'B'] },
        expected: { status: 200, result: { prices: [7, 0, 7, null, 7, 0] }, calls: [['A', 'B'], ['X']] } },
      { name: 'empty', input: { ids: [] }, expected: { status: 200, result: { prices: [] }, calls: [] } },
    ],
  }));
  prepare();
  assert.equal(run().status, 0);
  write('once.mjs', read('once.mjs').replace('return ids.map', 'return distinct.map'));
  assert.equal(run().status, 2);
  prepare();
  const broken = run();
  assert.equal(broken.status, 1);
  assert.equal(JSON.parse(broken.stderr).failed, 'six-lines');
});

test('C: a probe cannot silently change signed zero or decode invalid output as a replacement character', t => {
  const { read, write, prepare, run, tool } = project(t);
  const recipe = JSON.parse(read('acceptance.json'));
  const raw = (input, expected) => JSON.stringify({ ...recipe, cases: [{ name: 'protocol', input, expected }] });
  write('booking.mjs', "import {readFileSync} from 'node:fs'; console.log(Object.is(JSON.parse(readFileSync(0, 'utf8')), -0))");
  write('acceptance.json', raw('negative-zero', false).replace('"negative-zero"', '-0'));
  assert.equal(tool('prepare', 'acceptance.json').status, 2);
  write('acceptance.json', raw(null, '\uFFFD'));
  write('booking.mjs', 'process.stdout.write(Buffer.from([34, 255, 34]))');
  prepare();
  assert.equal(run().status, 1);
  write('booking.mjs', 'console.log(JSON.stringify("\\uFFFD"))');
  prepare();
  assert.equal(run().status, 0);
});
