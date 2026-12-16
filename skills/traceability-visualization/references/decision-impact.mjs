import { parseArgs } from 'node:util';
import { explain } from './decision-graph.mjs';
import { inputReader, snapshot, validate } from './decision-input.mjs';
import { markdown } from './decision-report.mjs';
import { requireValue } from './sources.mjs';

const usage = 'node decision-impact.mjs profile.json (--change change.json | --explain ref.json)'
  + ' [--annotations notes.json] [--as-of YYYY-MM-DD] [--changed namespace:path ...] [--format json|markdown]';

function main() {
  const opt = { type:'string' };
  const { values:v, positionals } = parseArgs({ allowPositionals:true, options:{
    change:opt, explain:opt, annotations:opt, 'as-of':opt, changed:{ ...opt, multiple:true },
    format:opt, help:{ type:'boolean' },
  } });
  if (v.help) return console.log(usage);
  const format = v.format ?? 'json';
  requireValue(positionals.length === 1 && (v.change !== undefined) !== (v.explain !== undefined) && ['markdown','json'].includes(format), usage);
  const today = new Date().toISOString().slice(0,10);
  function collect() {
    const { read, identify } = inputReader();
    const change = v.change === undefined ? undefined : validate('change', read(v.change));
    const ref = v.explain === undefined ? undefined : read(v.explain);
    const notes = v.annotations === undefined ? undefined : validate('annotations', read(v.annotations));
    const asOf = v['as-of'] ?? change?.as_of ?? today;
    const data = snapshot(positionals[0], asOf, v.changed, read);
    const query_fingerprint = identify(data, [v.change, v.explain, v.annotations, asOf, v.changed]);
    return { data, input:{ change, ref, notes, query_fingerprint } };
  }
  const { data, input } = collect();
  const result = explain(data, input);
  const output = format === 'markdown' ? markdown(result) : JSON.stringify(result, null, 2);
  requireValue(input.query_fingerprint === collect().input.query_fingerprint, '分析中に入力が変わりました');
  console.log(output);
}

try { main(); }
catch (error) {
  console.error(error instanceof SyntaxError ? 'JSONの記法を確認してください' : error.message);
  process.exitCode = 2;
}
