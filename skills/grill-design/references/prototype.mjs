// A local design experiment. No application files, network or persistent state.
import assert from 'node:assert/strict';
import { once } from './once.mjs';
import { batch } from './batch.mjs';

const single = (ids, read) => ids.map(id => read([id])[0]);
export const lookups = {
  single,
  distinct: (ids, read) => once(ids, keys => single(keys, read)),
  batch,
  combined: (ids, read) => once(ids, keys => batch(keys, read))
};

export const scenarios = [
  { ids: ['A','B','A','X','A','B'], catalog: [['A',7],['B',0]], expected: [7,0,7,null,7,0] },
  { ids: ['X','A','A'], catalog: [['A',8]], expected: [null,8,8] },
  { ids: [], catalog: [], expected: [] }
];

export function observe(lookup, { ids, catalog }) {
  const prices = new Map(catalog);
  const calls = [];
  const output = lookup([...ids], keys => {
    if (!keys.length || keys.length > 2) throw Error('catalog request limit');
    calls.push([...keys]);
    return keys.map(key => prices.get(key) ?? null);
  });
  return { requests: calls.length, keys: calls.flat().length, output, calls };
}

if (import.meta.main) {
  for (const scenario of scenarios) {
    console.log('Quote', scenario.ids);
    console.table(Object.entries(lookups).map(([design, lookup]) => {
      const { requests, keys, output, calls } = observe(lookup, scenario);
      assert.deepEqual(output, scenario.expected, design);
      return { design, requests, keys, calls: JSON.stringify(calls), prices: JSON.stringify(output) };
    }));
  }
}
