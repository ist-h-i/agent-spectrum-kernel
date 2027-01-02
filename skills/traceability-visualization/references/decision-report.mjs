import { label, pathText } from './decision-graph.mjs';
import { keyOf } from './decision-input.mjs';
import { html as traceHtml } from './report.mjs';
import { language } from './language.mjs';

const md = text => String(text).replace(/[\r\n]+/gu, ' ').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replace(/[\\\x60*_\[\]|~]/gu, '\\$&');
const place = s => s.path + (s.pointer ? '#' + s.pointer : ':' + s.line);
const actions = { keep:'維持', reconsider:'再検討', edit:'改訂', inspect:'要確認', retire_candidate:'廃止候補' };
const decisions = { required:'判断を依頼', unresolved:'権限・手続きを確認', no_new_decision:'追加の判断は未特定' };
const applicability = { applicable:'適用条件に該当', excluded:'適用条件に該当せず', unknown:'適用条件は未確認' };
const conditions = a => a.when_all ? applicability[a.applicability] : '条件の指定なし';
const necessity = { specified:'方式の指定あり', not_specified:'方式の指定なし', necessary:'必要な性質',
  conditional:'条件付き', replaceable:'代替可能', unknown:'必要性は未確認' };
const binding = { binding:'拘束あり', advisory:'推奨', observed:'観測のみ', unknown:'拘束は未確認' };
const aspects = { outcome:'業務結果', rule:'規則', boundary:'責務の分担', interface:'公開契約',
  implementation:'実装', check:'検査', context:'背景' };
const operations = { add:'追加', modify:'変更', remove:'削除' };
const meanings = { refines:'具体化', derives_from:'導出', satisfies:'実現に寄与', requires:'必要条件',
  governed_by:'適用する決定', justified_by:'採用理由', alternative_to:'代替案', conflicts_with:'矛盾', supersedes:'置換' };

function view({ query_fingerprint, change, impact, annotations, comparison, trace, historical = [], effects = [] }, locale) {
  const {ui,display,displayNotes} = locale ?? language();
  const records = new Map([...historical,...trace.records].map(r => [r.key,r]));
  const changes = change?.deltas.map(d => [ui(aspects[d.aspect]), ui(operations[d.operation]), d.targets?.join(ui('、')),
    d.description].filter(Boolean).join(' · ')) ?? [ui('設計の根拠と参照元を確認')];
  const notes = annotations.map(a => {
    const proposal = a.standing === 'proposed';
    const status = ui(proposal ? '関係の候補' : '原文に記載');
    const subject = label(a.subject), basis = label(a.basis), meaning = ui(meanings[a.meaning]);
    const context = [a.via === 'unlinked' ? ui('直接参照なし') : a.via,ui(conditions(a)),
      ...(a.when_all ?? []).map(label)].join(' · ');
    const source = a.source.path + '　' + a.source.anchor;
    return { keys:[keyOf(a.subject),keyOf(a.basis)], proposal, status, meaning, subject, basis, context, source,
      text:[status,subject,meaning,basis,context,source].join(' · ') };
  });
  const rows = impact.entries.map(e => {
    const r = records.get(keyOf(e.subject));
    const details = [
      ['経路',pathText(e,'\n',ui)],
      ['正本',[place(r.source), r.status, r.enforcement, r.note].filter(Boolean).join(' · ')],
      ['適用先',r.applies_to.join(ui('、')) || ui('指定なし')],
      ...(r.effective_from || r.effective_until ? [['適用期間',
        [r.effective_from ?? ui('開始日未指定'),r.effective_until ? ui('{0} の前日',r.effective_until) : ui('終了日未指定')].join(ui(' 〜 '))]] : []),
      ['担当',r.owner ?? ui('不明')], ['決定権の記載',r.authority ?? ui('未確認')],
      ['次の判断',[ui(decisions[e.decision]),e.decision_by].filter(Boolean).join(' · ')],
      ...e.assessments.map(a => ['評価案',[a.question, label(a.against), ui(necessity[a.necessity]), ui(binding[a.binding]),
        a.explanation, a.source.path, a.source.anchor].join(' · ')]),
      ...displayNotes(e.recheck).map(c => ['再検証',c]), ...displayNotes(e.gaps,r.gaps).map(g => ['要確認',g]),
    ];
    const action = e.action === 'reconsider' && locale && locale.lang.split('-')[0] !== 'ja' ? '再検討する' : actions[e.action];
    return { key:r.key, action:ui(action), reason:display(e.reason), id:label(r), title:r.title, details };
  });
  const differences = effects.map(e => display(e.summary));
  if (comparison) {
    for (const pair of comparison.renamed ?? [])
      differences.push([ui('改名'), label(pair.from) + ' → ' + label(pair.to), pair.reason,
        pair.changed_fields.length ? ui('内容変更　{0}',pair.changed_fields.join(ui('、'))) : ''].filter(Boolean).join(' · '));
    for (const [items,caption] of [[comparison.removed,'変更前のみ'],[comparison.added,'変更後のみ']])
      for (const e of items) differences.push([ui(caption), label(e.subject), e.via, e.basis.unresolved ?? label(e.basis),
        ui('参照版 {0}',e.observed_revision ?? '?')].join(' · '));
    const standing = note => note ? ui('{0}（{1}）',ui(note.standing === 'recorded' ? '原文に記載' : '候補'),
      ui(conditions(note))) : ui('該当なし・確認できず');
    for (const { previous, current } of comparison.annotations ?? []) {
      const note = current ?? previous;
      const source = n => n && [label(n.subject), ui(meanings[n.meaning]), label(n.basis), n.source.path,
        n.source.anchor, n.source.sha256, ...(n.when_all ?? []).map(label)].join(' · ');
      differences.push([ui('補足の変更'),standing(previous) + ' → ' + standing(current),note.via,
        source(previous),source(current)].filter(Boolean).join('　'));
    }
    differences.push(...comparison.previous.gaps.map(g => ui('変更前の不足　{0}',display(g))));
    for (const e of comparison.previous.entries) {
      differences.push(ui('変更前の経路　{0}',pathText(e,undefined,ui)));
      for (const gap of e.gaps) differences.push(ui('変更前の不足　{0}　{1}',label(e.subject),display(gap)));
      for (const c of e.recheck) differences.push(ui('変更前の検査　{0}',display(c)));
    }
  }
  return { id:impact.case_id, aspect:ui(change ? aspects[change.deltas[0].aspect] : '根拠'), date:impact.as_of, query_fingerprint, changes, rows, notes, differences,
    coverage:ui(impact.coverage === 'partial' ? '未確認あり' : '指定範囲内'), title:trace.title,
    gaps:displayNotes(impact.gaps), files:(trace.impact ?? []).map(k => label(records.get(k))) };
}

export function html(cases, locale = language()) {
  return traceHtml(cases[0].trace, cases.map(c => view(c,locale)), undefined, locale);
}

export function markdown(result) {
  const v = view(result);
  const lines = ['# ' + md(v.title), '', '基準日 ' + v.date + ' · ' + md(v.id) + ' · ' + v.coverage, '',
    '照会の識別値 ' + v.query_fingerprint, '', '参照先は →、参照元は ← で示します。評価案は承認や検証結果を代替しません。', ''];
  const item = (key, text) => lines.push('- ' + key + '　' + md(text));
  for (const change of v.changes) item('変更案',change);
  for (const g of v.gaps) item('要確認',g);
  for (const f of v.files) item('ファイル変更の候補',f);
  for (const d of v.differences) item('比較',d);
  for (const a of v.notes) item('補足',a.text);
  for (const e of v.rows) {
    lines.push('', '## ' + e.action + '　' + md(e.title) + '　' + md(e.id), '');
    item('理由',e.reason);
    for (const [k,text] of e.details) item(k,text);
  }
  return lines.join('\n') + '\n';
}
