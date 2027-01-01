import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { topicView } from './topic-view.mjs';

const kinds = {
  user_order: '依頼', requirement: '要求', specification: '仕様', adr: '設計判断',
  domain_rule: '業務ルール', architecture_constraint: '構造制約',
  implementation_constraint: '実装制約', contract: '契約',
};
const states = {
  accepted: '採択済み', proposed: '提案中', provisional: '暫定', active: '有効', observed: '実装で確認',
  superseded: '置換済み', deprecated: '非推奨', rejected: '却下', retired: '廃止', unknown: '不明',
};
const checks = {
  passed: '合格', failed: '失敗', skipped: 'スキップ', unverified: '証拠不明',
  stale: '旧版', missing: '未紐付け', applicable: '適用', unknown: '不明',
  inactive: '無効', not_run: '未実行',
};
const relations = {
  upstream: '上流', constraint: '制約', supersedes: '置換元', related: '関連', context: '背景',
};
const dates = {
  date: '原文の日付', created_at: '作成', decided_at: '決定', updated_at: '更新',
  effective_from: '適用開始', effective_until: '適用終了', review_due: '見直し期限',
};
const fields = {
  owner: '担当', authority: '決定権', criticality: '重大度', enforcement: '強制力',
  system: 'システム', component: 'コンポーネント', layer: '層', lifetime: '変更寿命', note: '補足',
};
const caveat = '合格は入力された証拠に基づく個別の検査結果です。要求全体の充足や検証範囲の十分性は別途確認してください。';
const label = (dict, value) => Object.hasOwn(dict, value) ? dict[value] : value;
const version = n => n == null ? '版不明' : '第' + n + '版';
const place = loc => loc.path + (loc.pointer ? '#' + loc.pointer : loc.line ? ':' + loc.line : '');
const entries = (r, labels) => Object.entries(labels).filter(([k]) => r[k] != null).map(([k, name]) => [name, r[k]]);

// Both presentations use the same resolved links, evidence and matrix cells. Never infer a roll-up status.
function present(report) {
  const impact = new Set(report.impact);
  const records = report.records.map(r => ({
    key: r.key, title: r.title, namespace: r.namespace, id: r.artifact_id + (r.item_id ? '#' + r.item_id : ''),
    version: version(r.revision), kind: label(kinds, r.kind), status: label(states, r.status),
    priority: r.priority ?? '未設定', source: place(r.source), applies_to: r.applies_to,
    fields: entries(r, fields), dates: entries(r, dates), gaps: r.gaps,
    matrix: report.targets.map(t => Object.hasOwn(r.matrix, t) ? r.matrix[t] : null),
    impacted: impact.has(r.key),
    links: r.links.map(l => ({ key: l.key, relation: label(relations, l.relation),
      label: l.label + (l.observed_revision ? ' · 参照時 ' + version(l.observed_revision) : '') })),
    checks: r.checks.map(c => ({
      status: c.status, target: c.target, selector: c.selector, executed_at: c.evidence?.executed_at,
      definition: [c.kind, c.namespace, place(c), '参照時 ' + version(c.observed_revision)].join(' · '),
      run: c.evidence && [c.evidence.result && '実行時の結果 ' + label(checks,c.evidence.result),
        c.evidence.executed_at, c.evidence.environment, c.evidence.command,
        c.evidence.run_id, c.evidence.path].filter(Boolean).join(' · '),
    })),
  }));
  return { ...report, records };
}

const asset = filename => readFileSync(new URL(filename, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const digest = text => createHash('sha256').update(text).digest('base64');

export { asset, kinds, states, relations, checks, label, version, place };

// All report content from the workspace goes through the inert JSON block.
export function page(title, body, css, js, content) {
  const data = JSON.stringify(content).replace(/</gu, '\\u003c');
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest(js)}'; style-src 'sha256-${digest(css)}'; base-uri 'none'; form-action 'none'">
<title>${title}</title><style>${css}</style></head>
<body>${body}
<script id="data" type="application/json">${data}</script>
<script>${js}</script></body></html>\n`;
}

export function html(input, decisions, result) {
  const report = present(input);
  const topics = result && topicView(result);
  const css = asset('report.css') + (decisions ? asset('decision-view.css') : '') + (topics ? asset('topic-view.css') : '');
  const js = asset('report.js') + (decisions ? asset('decision-view.js') : '') + (topics ? asset('topic-view.js') : '');
  return page('記録と検証', `<main>
<header><div><div class="eyebrow">ASK / 記録と検証</div><h1 id="title"></h1></div><div id="summary"></div></header>
<details id="scope"><summary id="as-of"></summary></details>
<aside id="issues" hidden></aside>
<noscript>このレポートを操作するにはブラウザーのJavaScriptを有効にしてください。テキスト版にはMarkdown形式を利用できます。</noscript>
${topics ? '<section id="topics" aria-label="判断と調査"></section>\n' : ''}<section id="search" aria-label="記録の検索">
<div id="filters">
<label>検索<input type="search" id="query" placeholder="ID・表題・担当・検査名"></label>
<label>種別<select id="kind"></select></label>
<label>状態<select id="state"></select></label>
<label>対象<select id="target"></select></label>
<label>優先度<select id="priority"></select></label>
<button id="reset">条件をクリア</button>
</div>
<details id="period"><summary id="period-summary">日付で絞り込む</summary>
<div class="period-fields">
<label>日付の種類<select id="date-field"></select></label>
<label>開始日<input type="date" id="from"></label>
<label>終了日<input type="date" id="until"></label>
</div></details>
<label id="impact" hidden><input type="checkbox" id="only-affected">変更の影響を受ける記録のみ</label>
</section>
<nav aria-label="表示方法" id="views"></nav>
<div class="line"><h2 id="count" role="status"></h2><small id="hint"></small>
<label id="sort">並び順<select id="order"><option value="id">ID順</option><option value="priority">優先度順</option></select></label>
</div>
<section id="results" aria-labelledby="count"></section>
<footer id="caveat"></footer>
<dialog aria-labelledby="name" id="record"><div class="line"><small id="reference"></small><button id="close" autofocus>閉じる</button></div>
<h2 id="name"></h2><div id="detail"></div></dialog>
</main>`, css, js, {report, checks, caveat, decisions, topics});
}

// Keep input paths, commands and multiline titles inside a single text cell.
const md = value => String(value).replace(/[\r\n]+/gu, ' ').replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;').replace(/[\\`*_\[\]|~]/gu, '\\$&');
const row = values => '| ' + values.map(md).join(' | ') + ' |';

export function markdown(input, result) {
  const report = present(input);
  const { records, targets } = report;
  const name = r => r.namespace + ' / ' + r.id + ' · ' + r.version;
  const cols = ['記録', '表題', '種別', '状態', '優先度', '要確認', ...(report.impact ? ['変更の影響'] : []), ...targets];
  const lines = ['# ' + md(report.title), '', '基準日 ' + md(report.as_of) + ' · ' + records.length + '件', '',
    ...report.projects.map(p => '- ' + md(p.namespace) + ' · ' + (p.state === 'available' ? '取得済み' : '取得不可')
      + (p.fingerprint ? ' · ' + md(p.fingerprint) : '')),
    '', 'レポートの識別値 ' + md(report.fingerprint), '', '## 収集時の要確認事項（' + report.issues.length + '件）', '',
    ...report.issues.map(i => '- ' + md([i.namespace, i.code, i.message].filter(Boolean).join(' · ')))];
  if (result) {
    const topics = topicView(result);
    lines.push('', '## 判断と調査', '', md(topics.scope), '', topics.caveat, '', '論点の識別値 ' + topics.identity,
      '', ...topics.warnings.map(w => '- ' + md(w)));
    if (topics.next) lines.push('', '次のページを取得する照会（--context 用）', '', '    ' + topics.next);
    for (const group of topics.shared) {
      lines.push('', '### ' + md(group.title), '', md(group.meta), '', ...group.work.map(pair => '- ' + md(pair.join('　'))));
    }
    for (const t of topics.items) {
      lines.push('', '### ' + t.action + '　' + md(t.question), '', md(t.meta), '',
        ...t.flags.map(f => '- ' + md(f)), ...[...t.summary,...t.details].map(pair => '- ' + md(pair.join('　'))),
        ...t.history.map(h => '- ' + md(h)), ...t.links.map(l => '- 関連記録　' + md(l.title)));
    }
  }
  lines.push('', '## マトリックス', '', caveat, '', '「—」は対象外です。', '', row(cols), row(cols.map(() => '---')));
  for (const r of records) lines.push(row([name(r), r.title, r.kind, r.status, r.priority, r.gaps.length + '件',
    ...(report.impact ? [r.impacted ? '該当' : '—'] : []), ...r.matrix.map(s => s ? label(checks, s) : '—')]));
  for (const r of records) {
    lines.push('', '### ' + md(r.kind) + '　' + md(name(r)) + '　' + md(r.title), '', '- 正本　' + md(r.source));
    for (const [k, v] of [...r.fields, ...r.dates]) lines.push('- ' + k + '　' + md(v));
    for (const l of r.links) lines.push('- ' + md(l.relation) + '　' + md(l.label) + (l.key == null ? '（未解決）' : ''));
    for (const c of r.checks) {
      lines.push('- 検査　' + md([c.target, label(checks, c.status), c.selector, c.definition].join(' · ')));
      if (c.run) lines.push('  - 実行記録　' + md(c.run));
    }
    for (const g of r.gaps) lines.push('- 要確認　' + md(g));
  }
  return lines.join('\n') + '\n';
}
