import test from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { lookups, observe, scenarios } from '../skills/grill-design/references/prototype.mjs';
import { measure, example } from '../skills/doubt-driven-development/references/measure.mjs';

test('A: a shared quote, independent alternatives and their synthesis', () => {
  const observations = Object.values(lookups).map(lookup => observe(lookup, scenarios[0]));
  for (const { output } of observations) assert.deepEqual(output, [7, 0, 7, null, 7, 0]);
  assert.deepEqual(observations.map(({ requests, keys }) => [requests, keys]), [[6,6],[3,3],[3,6],[2,3]]);
  for (const lookup of Object.values(lookups)) {
    for (const scenario of scenarios.slice(1)) assert.deepEqual(observe(lookup, scenario).output, scenario.expected);
  }
  assert.throws(() => observe((ids, read) => read(ids), scenarios[0]), /limit/);
});

test('A → E: the same proposed interface, measured with fresh inputs and an external oracle', async () => {
  const { results } = await measure({
    workload: scenarios[0], unit: 'requests', direction: 'min', rounds: 4, minimumGain: 1,
    variants: Object.entries(lookups).map(([id, lookup]) => ({
      id, hypothesis: id, run: input => {
        const { output, requests } = observe(lookup, input);
        input.expected.length = 0;
        return { output, value: requests };
      }
    })),
    check: ({ output }, { expected }) => isDeepStrictEqual(output, expected)
  });
  assert.deepEqual(results.map(r => r.median), [6, 3, 3, 2]);
  assert.deepEqual(results.map(r => r.verdict), ['baseline', 'improved', 'improved', 'improved']);
  assert.equal(scenarios[0].expected.length, 6);
});

test('E: preserve the reference and compare a combination against each isolated change', async () => {
  const { results } = await example();
  assert.deepEqual(results.map(r => r.verdict), ['baseline', 'improved', 'improved', 'improved', 'regression']);
  assert.deepEqual(results.map(r => r.median), [18, 10, 9, 6, undefined]);
  assert.deepEqual(results[3].comparisons.map(c => c.reference), results.slice(0, 3).map(r => r.id));
  assert.ok(results[3].comparisons.every(c => c.gain > 0));
});

const variant = (id, run) => ({ id, hypothesis: id, run });
const trials = {
  workload: [1], unit: 'points', direction: 'max', rounds: 3, minimumGain: 2,
  check: ({ correct }) => correct,
};
const always = value => () => ({ value, correct: true });

test('E: rotate order, hold overlapping ranges and reject improvements below the agreed floor', async () => {
  const order = [];
  const variants = [[10, 13, 10], [12, 14, 13], [14, 14, 14]].map((samples, i) =>
    variant(String(i), async () => { order.push(i); return { correct: true, value: samples.shift() }; }));
  const { results } = await measure({ ...trials, variants });
  assert.deepEqual(order, [0,1,2, 1,2,0, 2,0,1]);
  assert.deepEqual(results.map(r => r.verdict), ['baseline', 'inconclusive', 'inconclusive']);
  assert.deepEqual(results[1].samples, [12,14,13]);
  assert.equal(results[1].median, 13);
  assert.equal(results[1].comparisons[0].gain, 3);
});

test('E: broken checks and absent measurements never win, an invalid baseline blocks a comparison', async () => {
  const variants = [
    variant('base', always(10)), variant('missing', always(null)),
    variant('failed', () => { throw Error('failed'); }),
    variant('skipped', () => ({ value: 100 })),
    variant('broken', () => ({ value: 100, correct: false })),
    variant('slower', always(5)), variant('same', always(10)),
  ];
  const { results } = await measure({ ...trials, variants });
  assert.deepEqual(results.map(r => r.verdict),
    ['baseline', 'unverified', 'unverified', 'unverified', 'regression', 'worse', 'unchanged']);
  assert.equal(results[1].median, undefined);
  assert.deepEqual(results[2].samples, [null,null,null]);
  assert.deepEqual(results[2].issues.map(i => i.round), [1,2,3]);
  const unavailable = await measure({ ...trials, variants: [variants[2], variants[0]] });
  assert.equal(unavailable.results[1].verdict, 'unverified');
  for (const bad of [{ rounds: 1 }, { direction: 'typo' }, { minimumGain: -1 }, { variants: [variants[0], variants[0]] }]) {
    await assert.rejects(measure({ ...trials, variants, ...bad }));
  }
});

test('E: a gain against the original cannot hide a loss against the retained improvement', async () => {
  const refs = ['kept'];
  const variants = [
    variant('original', always(10)),
    variant('kept', always(20)),
    { ...variant('combined', () => {
      refs.length = 0;
      return { value: 15, correct: true };
    }), alsoCompare: refs },
  ];
  const { results } = await measure({ ...trials, variants });
  assert.equal(results[2].verdict, 'inconclusive');
  assert.deepEqual(results[2].comparisons.map(c => c.verdict), ['improved', 'worse']);
});

test('E: shared memory cannot change later runs, the caller or the independent oracle', async () => {
  const bytes = new Uint8Array(new SharedArrayBuffer(1));
  bytes[0] = 7;
  let calls = 0;
  const variants = [
    variant('base', ({ bytes }) => { calls++; return { value: 1, answer: bytes[0] }; }),
    variant('mutate', ({ bytes }) => { bytes[0] = 42; return { value: 9, answer: 42 }; }),
  ];
  const check = ({ answer }, { bytes }) => answer === bytes[0];
  for (const workload of [{ bytes }, { bytes: bytes.buffer }, new Map([['nested', new Set([bytes])]])]) {
    await assert.rejects(measure({ ...trials, workload, variants, check }), /SharedArrayBuffer/);
  }
  assert.equal(calls, 0);
  assert.equal(bytes[0], 7);
  const result = await measure({ ...trials, workload: { bytes: new Uint8Array([7]) }, variants, check });
  assert.equal(result.results[1].verdict, 'regression');
});

test('E: reject inputs whose cloned representation would change both the trial and its oracle', async () => {
  let calls = 0;
  const variants = [
    variant('decode', b => { calls++; return { value: 2, output: b.toString() }; }),
    variant('join', b => ({ value: 1, output: Array.from(b).join(',') })),
  ];
  const check = ({ output }, b) => output === b.toString();
  const bytes = Buffer.from('A');
  assert.equal(check(variants[1].run(bytes), bytes), false);
  class Quote { price = 7; }
  for (const workload of [bytes, { bytes }, new Quote()]) {
    await assert.rejects(measure({ ...trials, direction: 'min', minimumGain: 1, workload, variants, check }), /workload/);
  }
  assert.equal(calls, 0);
});
