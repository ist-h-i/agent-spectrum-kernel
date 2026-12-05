// For trusted local experiments. The caller supplies the workload and independent checks.
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { Serializer } from 'node:v8';

function compare(candidate, reference, direction, minimumGain) {
  if (reference.issues.length) return { reference: reference.id, verdict: 'unverified' };
  const [a, b] = direction === 'min' ? [candidate, reference] : [reference, candidate];
  const gain = b.median - a.median;
  const separation = b.min - a.max;
  let verdict = 'inconclusive';
  if (a.min === a.max && a.min === b.min && b.min === b.max) verdict = 'unchanged';
  else if (separation > 0 && separation >= minimumGain) verdict = 'improved';
  else if (a.min > b.max && a.min - b.max >= minimumGain) verdict = 'worse';
  return { reference: reference.id, gain, separation, verdict };
}

export async function measure({ workload, unit, direction, minimumGain, rounds, variants, check }) {
  assert.ok(typeof unit === 'string' && unit.trim() && ['min', 'max'].includes(direction));
  assert.ok(Number.isFinite(minimumGain) && minimumGain >= 0);
  assert.ok(Number.isSafeInteger(rounds) && rounds >= 2 && typeof check === 'function');
  assert.ok(Array.isArray(variants) && variants.length >= 2);
  const byId = new Map();
  const plan = [];
  for (const { id, hypothesis, run, alsoCompare = [] } of variants) {
    assert.ok(typeof id === 'string' && id.trim() && !byId.has(id));
    assert.ok(typeof hypothesis === 'string' && hypothesis.trim() && typeof run === 'function');
    assert.ok(Array.isArray(alsoCompare) && alsoCompare.every(ref => byId.has(ref)));
    plan.push({ run, references: [...new Set([variants[0].id, ...alsoCompare])] });
    byId.set(id, { id, hypothesis, samples: [], issues: [], comparisons: [] });
  }
  const fixture = structuredClone(workload);
  // structuredClone retains shared backing stores. The base serializer refuses
  // them even inside typed views, collections and cyclic graphs.
  new Serializer().writeValue(fixture);
  // A lossy clone would give the trial and its oracle the same wrong input.
  assert.ok(isDeepStrictEqual(fixture, workload), 'Cloning changes the workload. Use plain data.');
  const results = [...byId.values()];
  for (let round = 0; round < rounds; round++) {
    for (let offset = 0; offset < plan.length; offset++) {
      const i = (round + offset) % plan.length;
      const { samples, issues } = results[i];
      const issue = reason => issues.push({ round: round + 1, reason });
      let value = null;
      let stage = 'execution';
      try {
        const observation = await plan[i].run(structuredClone(fixture));
        if (Number.isFinite(observation?.value)) value = observation.value;
        else issue('missing measurement');
        stage = 'check';
        const ok = await check(observation, structuredClone(fixture));
        if (ok !== true) issue(ok === false ? 'regression' : 'unchecked');
      } catch {
        issue(stage + ' failed');
      }
      samples.push(value);
    }
  }
  for (const [i, result] of results.entries()) {
    if (result.issues.length) {
      result.verdict = result.issues.some(issue => issue.reason === 'regression') ? 'regression' : 'unverified';
      continue;
    }
    const sorted = result.samples.toSorted((a, b) => a - b);
    result.min = sorted[0];
    result.max = sorted.at(-1);
    const middle = Math.floor(rounds / 2);
    result.median = rounds % 2 ? sorted[middle] : sorted[middle - 1] / 2 + sorted[middle] / 2;
    if (i === 0) {
      result.verdict = 'baseline';
      continue;
    }
    result.comparisons = plan[i].references.map(id => compare(result, byId.get(id), direction, minimumGain));
    const verdicts = new Set(result.comparisons.map(c => c.verdict));
    result.verdict = verdicts.has('unverified') ? 'unverified'
      : verdicts.size === 1 ? result.comparisons[0].verdict : 'inconclusive';
  }
  return { unit, direction, minimumGain, rounds, results };
}

// Count actual comparisons for unique catalog keys. Never infer elapsed time from this count.
export function example() {
  const lookup = (stopEarly, memoize) => ({ keys, rows }) => {
    const cache = new Map();
    let value = 0;
    const output = keys.map(key => {
      if (cache.has(key)) return cache.get(key);
      let price = null;
      for (const row of rows) {
        value++;
        if (row[0] !== key) continue;
        price = row[1];
        if (stopEarly) break;
      }
      if (memoize) cache.set(key, price);
      return price;
    });
    return { value, output, cacheSize: cache.size };
  };
  return measure({
    workload: { keys: ['A','B','A','X','A','B'], rows: [['A',7],['B',0],['C',9]] },
    unit: 'key comparisons', direction: 'min', minimumGain: 1, rounds: 5,
    check: ({ output, cacheSize }) => isDeepStrictEqual(output, [7,0,7,null,7,0]) && cacheSize <= 3,
    variants: [
      { id: 'scan', hypothesis: 'Full scan for every line', run: lookup(false, false) },
      { id: 'stop', hypothesis: 'Unique keys allow early exit', run: lookup(true, false) },
      { id: 'memo', hypothesis: 'Reuse within one quote', run: lookup(false, true) },
      { id: 'both', hypothesis: 'Skip repeated scans and suffixes', run: lookup(true, true), alsoCompare: ['stop','memo'] },
      { id: 'skip', hypothesis: 'Negative control: skip all work', run: () => ({ value: 0, output: [], cacheSize: 0 }) }
    ]
  });
}

if (import.meta.main) console.log(JSON.stringify(await example(), null, 2));
