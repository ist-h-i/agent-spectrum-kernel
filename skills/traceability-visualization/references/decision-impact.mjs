import { parseArgs } from 'node:util';
import { reportLanguage } from './language.mjs';
import { enrich } from './decision-evaluation.mjs';
import { compare, explain } from './decision-graph.mjs';
import { inputReader, snapshot, validate } from './decision-input.mjs';
import { html, markdown } from './decision-report.mjs';
import { hash, requireValue } from './sources.mjs';

const usage = 'node decision-impact.mjs profile.json (--change change.json ... | --explain ref.json)'
  + ' [--observations effects.json ...] [--annotations notes.json] [--as-of YYYY-MM-DD] [--changed namespace:path ...]'
  + ' [--before base-profile.json [--before-annotations base-notes.json] [--renames pairs.json]] [--evaluation review.json ...] [--format json|markdown|html] [--lang tag] [--labels file]';

function main() {
  const opt = { type:'string' };
  const { values:v, positionals } = parseArgs({ allowPositionals:true, options:{
    change:{ ...opt, multiple:true }, explain:opt, annotations:opt, 'as-of':opt, changed:{ ...opt, multiple:true },
    observations:{ ...opt, multiple:true }, before:opt, renames:opt, 'before-annotations':opt, evaluation:{ ...opt, multiple:true }, format:opt, lang:opt, labels:opt, help:{ type:'boolean' },
  } });
  if (v.help) return console.log(usage);
  const format = v.format ?? 'json';
  const locale = reportLanguage(v);
  requireValue(positionals.length === 1 && (v.change !== undefined) !== (v.explain !== undefined)
    && ['markdown','json','html'].includes(format), usage);
  requireValue(!v.observations || v.change, '動作の観測には変更案が必要です');
  requireValue(!v.evaluation || v.change, '評価案には変更案が必要です');
  requireValue(v['before-annotations'] === undefined || v.before !== undefined, '変更前のプロファイルが必要です');
  requireValue(v.renames === undefined || v.before !== undefined, '改名の比較には変更前のプロファイルが必要です');
  const today = new Date().toISOString().slice(0,10);
  function collect() {
    const { read, identify } = inputReader();
    const changes = v.change?.map(path => validate('change', read(path))) ?? [undefined];
    const ref = v.explain === undefined ? undefined : read(v.explain);
    const notes = v.annotations === undefined ? undefined : validate('annotations', read(v.annotations));
    const asOf = v['as-of'] ?? changes[0]?.as_of ?? today;
    requireValue(new Set(changes.map(c => c?.case_id)).size === changes.length, '変更案のIDが重複しています');
    const data = snapshot(positionals[0], asOf, v.changed, read, undefined, locale);
    const before = v.before === undefined ? undefined : snapshot(v.before, asOf, v.changed, read, undefined, locale);
    const renames = v.renames === undefined ? [] : read(v.renames);
    const previousNotes = v['before-annotations'] === undefined ? undefined : validate('annotations', read(v['before-annotations']));
    const observations = new Map();
    for (const file of v.observations ?? []) {
      const doc = read(file);
      const id = doc?.case_id;
      requireValue(id && !observations.has(id) && changes.some(c => c.case_id === id),'動作の観測対象が不明または重複しています');
      observations.set(id,doc);
    }
    const fingerprint = identify(data, [v.change,v.explain,v.annotations,asOf,v.changed,v.before,
      v['before-annotations'],before?.trace.fingerprint,before?.blocked]);
    const inputs = changes.map(change => ({ change, ref, notes, observations:observations.get(change?.case_id),
      query_fingerprint:hash(JSON.stringify([fingerprint, change?.case_id])) }));
    const evaluation = new Map();
    for (const file of v.evaluation ?? []) {
      const doc = read(file);
      const id = doc?.impact?.case_id;
      requireValue(id && !evaluation.has(id) && changes.some(c => c.case_id === id), '評価案の対象が不明または重複しています');
      evaluation.set(id,doc);
    }
    return { data, before, previousNotes, renames, inputs, evaluation, digest:identify(data, [fingerprint,v.evaluation]) };
  }

  const { data, before, previousNotes, renames, inputs, evaluation, digest } = collect();
  const cases = inputs.map(input => {
    const result = explain(data, input, before, locale?.message);
    if (before) compare(before, data, result, previousNotes, renames, locale?.message);
    const review = evaluation.get(result.impact.case_id);
    if (review) enrich(data, result, review, locale?.message);
    return result;
  });
  const result = cases.length === 1 ? cases[0] : { trace:data.trace, cases:cases.map(({ trace, ...one }) => one) };
  const output = format === 'markdown' ? cases.map(markdown).join('\n') :
    format === 'html' ? html(cases,locale) : JSON.stringify(result, null, 2);
  requireValue(digest === collect().digest, '分析中に入力が変わりました');
  console.log(output);
}

try { main(); }
catch (error) {
  console.error(error instanceof SyntaxError ? 'JSONの記法を確認してください' : error.message);
  process.exitCode = 2;
}
