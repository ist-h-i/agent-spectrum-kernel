import { label, pathText } from './decision-graph.mjs';
import { keyOf } from './decision-input.mjs';

const md = text => String(text).replace(/[\r\n]+/gu, ' ').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replace(/[\\\x60*_\[\]|~]/gu, '\\$&');
const place = s => s.path + (s.pointer ? '#' + s.pointer : ':' + s.line);

export function markdown({ query_fingerprint, change, impact, annotations, trace }) {
  const records = new Map(trace.records.map(r => [r.key, r]));
  const lines = ['# ' + md(trace.title), '', '基準日 ' + impact.as_of + ' · ' + md(impact.case_id)
    + ' · ' + (impact.coverage === 'partial' ? '未確認あり' : '指定範囲内'), '',
    '照会の識別値 ' + query_fingerprint, '', '参照先は →、参照元は ← で示します。判断や承認は確定しません。', ''];
  const item = (k, text) => lines.push('- ' + k + '　' + md(text));
  for (const d of change?.deltas ?? []) item('変更案', [d.aspect, d.operation, d.description].join(' · '));
  for (const g of impact.gaps) item('要確認', g);
  for (const k of trace.impact ?? []) item('ファイル変更の候補', label(records.get(k)));
  for (const a of annotations) item(a.standing === 'recorded' ? '原文に記載' : '関係の候補',
    [label(a.subject), a.meaning, label(a.basis), a.via, a.source.path, a.source.anchor,
      ...(a.when_all ?? []).map(r => '条件の成立は未確認 ' + label(r))].join(' · '));
  for (const e of impact.entries) {
    const r = records.get(keyOf(e.subject));
    lines.push('', '## ' + md(r.title) + '　' + md(label(r)), '');
    item('経路', pathText(e));
    item('正本', [place(r.source), r.status, r.enforcement, r.note].filter(Boolean).join(' · '));
    item('担当', r.owner ?? '不明');
    item('決定権の記載', r.authority ?? '未確認');
    item('要確認', e.reason);
    for (const g of e.gaps) item('不足', g);
    for (const c of e.recheck) item('検査', c);
  }
  return lines.join('\n') + '\n';
}
