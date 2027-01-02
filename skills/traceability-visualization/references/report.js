'use strict';
const get = id => document.getElementById(id);
const { report, checks, caveat } = JSON.parse(get('data').textContent);
const { projects, records, targets, issues } = report;
const byKey = new Map(records.map(r => [r.key, r]));
const incoming = new Map(records.map(r => [r.key, []]));
const dates = new Map();
for (const r of records) {
  for (const link of r.links) incoming.get(link.key)?.push({ from: r, link });
  const events = [...r.dates];
  for (const c of r.checks) if (c.executed_at) events.push(['検査', c.executed_at, c.target + ' / ' + c.selector]);
  dates.set(r.key, events.length ? events : [['日付なし', '']]);
}
const results = get('results');
const dialog = get('record');
const views = ['一覧', 'マトリックス', '関係図', '時系列', '要確認'];
let view = views[0];
let focusKey;

// All input, including evidence commands and file locations, is shown as text.
function add(parent, tag, text, css) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (css) el.className = css;
  parent.append(el);
  return el;
}

function button(parent, title, action, css) {
  const el = add(parent, 'button', title, css);
  el.addEventListener('click', action);
  return el;
}

const nameOf = r => [r.namespace, r.kind, r.id, r.version].join(' / ');
function recordButton(parent, r, action = () => inspect(r)) {
  const el = button(parent, null, action, 'record');
  add(el, 'small', nameOf(r));
  add(el, 'strong', r.title);
  return el;
}
function badge(parent, status) {
  if (!status) return add(parent, 'span', '—', 'muted');
  const el = add(parent, 'span', Object.hasOwn(checks, status) ? ui(checks[status]) : status, 'badge');
  el.dataset.status = status;
}
function list(parent, values, css) {
  const ul = add(parent, 'ul', null, css);
  for (const text of values) add(ul, 'li', text);
}

document.title = get('title').textContent = report.title;
get('as-of').textContent = ui('基準日 {0}　·　収集範囲と識別値', report.as_of);
get('caveat').textContent = caveat;
const attention = records.filter(r => r.gaps.length);
for (const [value, caption] of [[projects.length, 'プロジェクト'], [records.length, '記録'], [attention.length, '要確認の記録']]) {
  const metric = add(get('summary'), 'div');
  add(metric, 'strong', value);
  add(metric, 'small', ui(caption));
}
list(get('scope'), projects.map(p => [p.namespace, ui(p.state === 'available' ? '取得済み' : '取得不可'), p.fingerprint]
  .filter(Boolean).join(' · ')).concat(ui('レポート · {0}', report.fingerprint)));
if (issues.length) {
  get('issues').hidden = false;
  const block = add(get('issues'), 'details');
  add(block, 'summary', ui('収集時の要確認事項　{0}件（絞り込み対象外）', issues.length));
  block.open = issues.length <= 3;
  list(block, issues.map(i => [i.namespace, i.code, i.message].filter(Boolean).join(' · ')));
}
const priorityLabel = value => value === 'unset' ? ui('未設定') : value;
function options(select, pairs) {
  const labels = new Map(pairs);
  const counts = new Map();
  for (const text of labels.values()) counts.set(text, (counts.get(text) ?? 0) + 1);
  select.add(new Option(ui('すべて'), ''));
  for (const value of [...labels.keys()].sort()) {
    const label = labels.get(value);
    select.add(new Option(counts.get(label) > 1 ? label + ' (' + value + ')' : label, value));
  }
}
options(get('kind'), records.map(r => [r.kindCode, r.kind]));
options(get('state'), records.map(r => [r.statusCode, r.status]));
options(get('target'), targets.map(t => [t, t]));
options(get('priority'), records.map(r => [r.priority, priorityLabel(r.priority)]));
options(get('date-field'), records.flatMap(r => dates.get(r.key).map(([field]) => [field, ui(field)])));
if (report.impact) {
  get('impact').hidden = false;
  get('only-affected').checked = true;
}
get('search').oninput = render;
get('order').onchange = render;
function reset() {
  for (const id of ['query', 'kind', 'state', 'target', 'priority', 'date-field', 'from', 'until']) get(id).value = '';
  get('only-affected').checked = false;
}
get('reset').onclick = () => { reset(); render(); };
for (const title of views) button(get('views'), ui(title), () => { view = title; render(); });
get('close').onclick = () => dialog.close();

function selectedDates(r) {
  const field = get('date-field').value;
  const from = get('from').value;
  const until = get('until').value;
  return dates.get(r.key).filter(([name, value]) => (!field || field === name) &&
    (!from || value >= from) && (!until || (value && value.slice(0, 10) <= until)));
}

const collator = new Intl.Collator('ja', { numeric: true });
function filtered() {
  const text = get('query').value.trim().toLowerCase();
  const target = get('target').value;
  const byPriority = get('order').value === 'priority';
  return records.filter(r =>
    (!get('only-affected').checked || r.impacted) &&
    (!get('kind').value || r.kindCode === get('kind').value) &&
    (!get('state').value || r.statusCode === get('state').value) &&
    (!get('priority').value || r.priority === get('priority').value) &&
    (!target || r.matrix[targets.indexOf(target)] != null || r.applies_to.includes(target)) &&
    selectedDates(r).length &&
    (!text || [r.namespace, r.kindCode, r.id, r.revision, r.title, r.statusCode, r.source, ...r.fields.map(([,value]) => value),
      ...r.checks.flatMap(c => [c.selector, c.target, c.executed_at, c.terms])].join(' ').toLowerCase().includes(text))
  ).sort((a, b) => (byPriority && collator.compare(a.priority, b.priority)) || collator.compare(a.id, b.id));
}

function inspect(r) {
  focusKey = r.key;
  get('reference').textContent = nameOf(r);
  get('name').textContent = r.title;
  const detail = get('detail');
  detail.replaceChildren();
  if (r.gaps.length) list(detail, r.gaps, 'warnings');
  const dl = add(detail, 'dl');
  for (const [key, text] of [['種別', r.kind], ['状態', r.status], ['優先度', priorityLabel(r.priority)],
    ['正本', r.source], ['適用先', r.applies_to.join(ui('、')) || ui('未指定')], ...r.fields, ...r.dates]) {
    add(dl, 'dt', ui(key));
    add(dl, 'dd', text);
  }
  r.matrix.forEach((state, i) => {
    if (!state) return;
    add(dl, 'dt', targets[i]);
    badge(add(dl, 'dd'), state);
  });
  add(detail, 'h3', ui('参照関係'));
  const links = add(detail, 'div', null, 'links');
  for (const link of r.links) {
    const title = link.relation + '　' + link.label;
    if (byKey.has(link.key)) button(links, title, () => inspect(byKey.get(link.key)));
    else add(links, 'span', ui('{0}（未解決）', title));
  }
  for (const edge of incoming.get(r.key)) {
    button(links, ui('参照元（{0}）　{1}', edge.link.relation, nameOf(edge.from)), () => inspect(edge.from));
  }
  if (!links.childElementCount) add(links, 'small', ui('参照の登録なし'));
  add(detail, 'h3', ui('検査と実行記録'));
  if (!r.checks.length) add(detail, 'small', ui('検査の登録なし'));
  for (const c of r.checks) {
    const item = add(detail, 'article');
    badge(item, c.status);
    add(item, 'strong', c.target + ' / ' + c.selector);
    add(item, 'small', c.definition);
    add(item, 'p', c.run || ui('実行記録なし'));
  }
  add(detail, 'small', caveat);
  if (!dialog.open) dialog.showModal();
  get('close').focus();
  dialog.scrollTop = 0;
}

function table(rows) {
  const matrix = view === 'マトリックス';
  const headings = matrix ? targets : (view === '一覧' ? ['状態', '優先度', '担当', '日付'] : ['確認事項']).map(key => ui(key));
  const wrap = add(results, 'div', null, 'table');
  const grid = add(wrap, 'table', null, 'compact');
  grid.setAttribute('aria-label', ui(view));
  const head = grid.createTHead().insertRow();
  for (const text of [ui('記録'), ...headings, ...(view === '要確認' ? [] : [ui('要確認')])]) {
    add(head, 'th', text).scope = 'col';
  }
  const body = grid.createTBody();
  for (const r of rows) {
    const tr = body.insertRow();
    const name = add(tr, 'th');
    name.scope = 'row';
    recordButton(name, r);
    if (view === '要確認') {
      list(tr.insertCell(), r.gaps);
      continue;
    }
    if (matrix) {
      for (const state of r.matrix) badge(tr.insertCell(), state);
    } else {
      const owner = r.fields.find(([k]) => k === '担当')?.[1];
      const note = r.fields.some(([k]) => k === '補足');
      for (const text of [note ? ui('{0}（補足あり）', r.status) : r.status, priorityLabel(r.priority), owner ?? ui('未記載')]) tr.insertCell().textContent = text;
      const date = tr.insertCell();
      for (const [field, value] of selectedDates(r)) add(date, 'small', ui(field) + ' ' + value.slice(0,10));
    }
    if (r.gaps.length) button(tr.insertCell(), ui('{0}件', r.gaps.length), () => inspect(r), 'alert');
    else tr.insertCell().textContent = '—';
  }
  for (const tr of body.rows) {
    for (const cell of tr.cells) cell.dataset.label = head.cells[cell.cellIndex].textContent;
  }
}

function timeline(rows) {
  const events = [];
  for (const r of rows) {
    for (const [type, date, detail] of selectedDates(r)) events.push({ label: detail ? ui(type) + ' · ' + detail : ui(type), date, r });
  }
  events.sort((a, b) => (b.date ? Date.parse(b.date) : -Infinity) - (a.date ? Date.parse(a.date) : -Infinity));
  const line = add(results, 'ol', null, 'timeline');
  for (const e of events) {
    const row = add(line, 'li');
    const when = add(row, 'div');
    add(when, 'time', e.date || ui('未記載'));
    add(when, 'small', e.label);
    recordButton(row, e.r);
  }
}

// A one-hop graph stays bounded even when references form cycles.
function graph(rows) {
  const active = rows.find(r => r.key === focusKey) ?? rows[0];
  const field = add(results, 'label', ui('中心の記録'));
  const select = add(field, 'select');
  for (const r of rows) select.add(new Option(nameOf(r) + '　' + r.title, r.key, false, r === active));
  function follow(record) {
    focusKey = record.key;
    if (!rows.includes(record)) reset();
    render();
    get('results').querySelector('select').focus();
  }
  select.onchange = () => follow(byKey.get(select.value));
  const map = add(results, 'div', null, 'graph');
  const upstream = add(map, 'section');
  add(upstream, 'h3', ui('参照先'));
  for (const link of active.links) {
    const target = byKey.get(link.key);
    const node = add(upstream, 'div');
    add(node, 'small', link.relation + ' · ' + link.label);
    if (target) recordButton(node, target, () => follow(target));
    else add(node, 'span', ui('未解決'), 'alert');
  }
  if (!active.links.length) add(upstream, 'small', ui('参照の登録なし'));
  const center = add(map, 'section', null, 'center');
  add(center, 'h3', active.kind);
  recordButton(center, active);
  const downstream = add(map, 'section');
  add(downstream, 'h3', ui('参照元'));
  const edges = incoming.get(active.key);
  for (const { link, from } of edges) {
    const node = add(downstream, 'div');
    add(node, 'small', link.relation);
    recordButton(node, from, () => follow(from));
  }
  if (!edges.length) add(downstream, 'small', ui('参照元の登録なし'));
}

function render() {
  const noDate = get('date-field').value === '日付なし';
  for (const id of ['from', 'until']) {
    get(id).disabled = noDate;
    if (noDate) get(id).value = '';
  }
  const start = get('from').value, end = get('until').value;
  const range = start || end ? ui('{0}〜{1}', start, end) : '';
  get('period-summary').textContent = [ui('日付で絞り込む'), ui(get('date-field').value), range].filter(Boolean).join(' · ');
  get('sort').hidden = view === '時系列';
  const filteredRows = filtered();
  const rows = view === '要確認' ? filteredRows.filter(r => r.gaps.length) : filteredRows;
  for (const [i, b] of [...get('views').children].entries()) b.setAttribute('aria-pressed', String(views[i] === view));
  get('count').textContent = ui('{0}　{1} / {2}件', ui(view), rows.length, records.length);
  get('hint').textContent = ui({
    一覧: '記録名から詳細を開けます。',
    マトリックス: targets.length ? '「—」は対象外です。合格は個別検査の結果です。' : '検証対象の登録なし',
    関係図: '中心を選ぶと詳細を開きます。条件外の記録に移ると絞り込みを解除します。',
    時系列: '日付の新しい順。日付のない記録は末尾に表示します。',
    要確認: '収集時の問題は上部に表示します。',
  }[view]);
  results.replaceChildren();
  if (start && end && start > end) add(results, 'p', ui('開始日は終了日以前の日付にしてください。'), 'empty');
  else if (!rows.length) add(results, 'p', view === '要確認' ? ui('この条件で要確認の記録はありません。') : ui('該当する記録はありません。'), 'empty');
  else if (view === '時系列') timeline(rows);
  else if (view === '関係図') graph(rows);
  else table(rows);
}
render();
