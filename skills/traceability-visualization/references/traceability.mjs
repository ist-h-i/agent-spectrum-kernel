import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs, isDeepStrictEqual } from 'node:util';
import { reportLanguage } from './language.mjs';
import { build } from './matrix.mjs';
import { html, markdown } from './report.mjs';
import { hash, requireValue, semanticPath } from './sources.mjs';

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const usage = [
  'node traceability.mjs --sync-graph | --check-graph  (project root with .ask/models/profile.json)',
  'node traceability.mjs profile.json --context query.json [--annotations notes.json] [--as-of YYYY-MM-DD]',
  'node traceability.mjs profile.json --topics path [--previous-topics path] [--context query.json] [--as-of YYYY-MM-DD] [--format json|html|markdown] [--lang tag] [--labels file]',
  'node traceability.mjs (profile.json | --adrs docs/adr)',
  '  [--as-of YYYY-MM-DD] [--format json|html|markdown] [--lang tag] [--labels file] [--changed namespace:path ...]',
  '  [--additions proposals.json] [--spec-index namespace] [--check saved.json] [--fail-on-required]',
].join('\n');

function specIndex(report, namespace, config) {
  requireValue(config && !config.indexes?.length, '指定した名前空間の正本が必要');
  const items = report.records.filter((row) => row.namespace === namespace && row.kind === 'specification')
    .map((row) => {
      const { artifact_id, item_id, revision, source, status, lifetime, title, applies_to } = row;
      requireValue(item_id && revision, '仕様索引には項目IDと版が必要');
      const checks = row.checks.map(({ path, selector, line, kind, target, namespace: origin }) => {
        requireValue(origin === namespace, '別のプロジェクトの検査は横断レポートで確認');
        return { path, line, selector, kind, target };
      });
      const gaps = applies_to.filter((target) => !checks.some((c) => c.target === target))
        .map((target) => target + ' · 検査との対応なし');
      if (!applies_to.length && !checks.length) gaps.push('検査との対応なし');
      const item = { spec_ref: { artifact_id, item_id, observed_revision: revision },
        title, status, lifetime, source, applies_to, checks, gaps };
      for (const link of row.links) {
        const field = { constraint:'constraint_refs', context:'context_refs', related:'related_spec_refs' }[link.relation];
        if (!field) continue;
        const [namespace, kind, artifact_id, item_id] = JSON.parse(link.key);
        (item[field] ??= []).push({ namespace, kind, artifact_id, item_id: item_id ?? undefined,
          observed_revision: link.observed_revision });
      }
      return item;
    });
  const generator = { command:'node traceability.mjs <profile> --spec-index ' + namespace,
    digest:hash(['sources.mjs','matrix.mjs','traceability.mjs'].map((file) =>
      hash(readFileSync(new URL(file, import.meta.url)))).concat(hash(readFileSync(semanticPath))).join(':')) };
  const { root, evidence, ...source_scope } = config;
  return { format_version:'2.0', generator, source_scope,
    source_fingerprint:hash(JSON.stringify([generator, source_scope, report.source_fingerprint])), items };
}

async function main() {
  const opt = { type:'string' }, flag = { type:'boolean' };
  const { positionals, values } = parseArgs({ allowPositionals:true, options: {
    'sync-graph':flag, 'check-graph':flag, 'if-snapshot':opt,
    context:opt, annotations:opt, additions:opt, adrs:opt, 'as-of':opt, format:opt, lang:opt, labels:opt, changed:{ ...opt, multiple:true }, 'spec-index':opt,
    check:opt, 'fail-on-required':flag, help:flag, topics:opt, 'previous-topics':opt,
  } });
  const expected = values['if-snapshot'];
  if (expected !== undefined) requireValue(values['sync-graph'] && expected,usage);
  if (values.help) return console.log(usage);
  if (values['sync-graph'] || values['check-graph']) {
    requireValue(!positionals.length && Object.keys(values).length === (expected ? 2 : 1),usage);
    const graph = await import('./development-graph.mjs');
    const refresh = expected ? await graph.prepareManagedGraph(process.cwd(),expected)
      : await graph.prepareDevelopmentGraph(process.cwd());
    return console.log(JSON.stringify(await refresh({check:values['check-graph']})));
  }
  requireValue(positionals.length === (values.adrs === undefined ? 1 : 0), usage);
  const locale = reportLanguage(values);
  if (values.topics !== undefined) {
    const format = values.format ?? 'json';
    requireValue(values.topics && ['json','html','markdown'].includes(format)
      && Object.keys(values).every(k => ['topics','previous-topics','context','as-of','format','lang','labels'].includes(k)),usage);
    const { queryTopics } = await import('./context-query.mjs');
    const { trace,result } = await queryTopics(positionals[0],values.topics,values.context,values['as-of'],values['previous-topics'],locale);
    return console.log(format === 'html' ? html(trace,undefined,result,locale)
      : format === 'markdown' ? markdown(trace,result) : JSON.stringify(result));
  }
  requireValue(values['previous-topics'] === undefined,usage);
  if (values.context !== undefined) {
    requireValue(positionals.length && Object.keys(values).every(k => ['context','annotations','as-of'].includes(k)), usage);
    const { queryContext } = await import('./context-query.mjs');
    const result = await queryContext(positionals[0], values.context, values.annotations, values['as-of']);
    return console.log(JSON.stringify(result));
  }
  requireValue(values.annotations === undefined, usage);
  const profile = positionals.length ? read(positionals[0]) :
    { title:'設計判断の一覧', projects:[{ namespace:'local', root:'.', adrs:[values.adrs] }] };
  const base = positionals.length ? dirname(resolve(positionals[0])) : process.cwd();
  const format = values.format ?? 'json';
  requireValue(['json','html','markdown'].includes(format), usage);
  const ns = values['spec-index'];
  if (ns !== undefined) {
    requireValue(ns && format === 'json' && !values.changed && !values['fail-on-required'], usage);
    for (const p of profile.projects) delete p.evidence;
  }
  let additions;
  if (values.additions !== undefined) {
    requireValue(!ns && format === 'json' && positionals.length && values.check === undefined, usage);
    additions = read(values.additions);
    requireValue(Array.isArray(additions) && additions.length, '作成候補の配列が必要');
  }
  const report = build(profile, base, { additions, msg:locale?.message, asOf:values['as-of'] ?? new Date().toISOString().slice(0,10), changes:values.changed });
  if (additions && report.issues.length) process.exitCode = 1;
  if (ns && report.issues.length) {
    console.error(JSON.stringify(report.issues));
    process.exitCode = values.check === undefined ? 2 : 1;
    return;
  }
  const output = ns ? specIndex(report, ns, profile.projects.find((p) => p.namespace === ns)) : report;
  if (values.check !== undefined) {
    if (report.issues.length || !isDeepStrictEqual(read(values.check), JSON.parse(JSON.stringify(output)))) {
      console.error('索引または参照を再確認してください');
      process.exitCode = 1;
    }
  }
  if (values['fail-on-required'] && (report.issues.length || report.records.some((r) =>
    r.enforcement === 'required' && (r.gaps.length || Object.values(r.matrix).some((s) => !['passed','inactive'].includes(s)))))) {
    console.error('入力または必須項目に未解決の問題があります');
    process.exitCode = 1;
  }
  if (locale && (!positionals.length || profile.title == null)) output.title = locale.ui(output.title);
  console.log(format === 'html' ? html(output,undefined,undefined,locale) : format === 'markdown' ? markdown(output) : JSON.stringify(output, null, 2));
}

try { await main(); }
catch (error) {
  console.error(error instanceof SyntaxError ? 'JSONの記法を確認してください' : error.message);
  process.exitCode = 2;
}
