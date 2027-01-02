import { language } from './language.mjs';

// One rendering model keeps the keyboard view and the text export in sync.
const actions = {decide:'今決める',waiting:'回答を待つ',investigate:'技術側で調べる',later:'後で決める',
  pending_reflection:'決定済みで反映待ち',closed:'終了',review:'要確認'};
const states = {new:'新規',deferred:'保留',investigating:'調査中',waiting:'回答待ち',
  decided:'決定',withdrawn:'取り下げ',reopened:'再検討'};
const kinds = {choice:'選択',investigation:'事実調査',conflict:'制約の矛盾'};
const stages = {overview:'一覧',understand:'調査',specification:'仕様',design:'設計',implementation:'実装',
  review:'レビュー',verification:'検証',checkpoint:'定例点検',completion:'先行判断・調査の完了'};
const labels = {
  unassigned:'担当者を確認',due:'点検日が到来',checkpoint:'定例で点検',unlinked:'モデルに未接続',
  forbidden:'許可範囲外',unavailable:'取得不可',invalid:'形式または履歴を確認',baseline:'比較元を確認',
  trace_revision:'記録または検査に参照版の不一致があります',trace_input:'取得できない記録があります',
  conflict:'正本が競合',revision:'版または履歴が不一致',rollback:'版の巻き戻し',missing:'前回の論点が見つかりません',
  cycle:'先行依存が循環',missing_topic:'先行する論点が不明',missing_related:'関連先が不明',
  stale_ref:'参照版が不一致',broken_ref:'参照先が不明',
  unconfirmed_index:'外部索引の鮮度が不明',future:'基準日より後の記録',layer_unknown:'層が不明な記録あり',
  c4_unavailable:'構造モデルを取得できません',c4_unconfirmed:'構造モデルの根拠を要確認',
  c4_capability_missing:'構造モデルの機能は未導入',unresolved_binding:'コードとの対応が不明',
};
const explain = (code,ui) => Object.hasOwn(labels,code) ? ui(labels[code]) : code;
const facts = (ui,t,fields) => Object.entries(fields).filter(([k]) => t[k]?.length)
  .map(([k,label]) => [ui(label),Array.isArray(t[k]) ? t[k].join(ui('、')) : t[k]]);
const stage = (ui,{operation,namespace,layer,path,completed,topic_id,ticket,ref}) =>
  [ui(stages[operation]),namespace,layer,path,completed,topic_id,ticket,ref && name(ui,ref)].filter(Boolean).join(' / ');
const identity = ref => [ref.namespace,ref.model,ref.kind,ref.artifact_id,ref.item_id];
const refTerms = ref => ref ? [...identity(ref),ref.observed_revision] : [];
const name = (ui,ref) => [...identity(ref),
  ref.observed_revision && ui('第{0}版',ref.observed_revision)].filter(Boolean).join(' / ');

function item(t,ui) {
  const summaryFields = {comparison:'結果の違い',recommendation:'推奨と理由',tradeoff:'最大の不利益',
    waiting_for:'先に必要な判断',blocks:'止まる作業',can_continue:'進められる作業'};
  const detailFields = {scope:'適用範囲',origin:'依頼元',source:'論点の正本',proposal_origin:'原案の出所',
    changeability:'変更の可否',recovery:'復旧方法',affected:'影響先',counterevidence:'反証・未確認事項',
    depends_on:'先行する判断',related:'関連のみ',split_from:'分割元',merged_from:'統合元',replaces:'置換元',tickets:'チケット'};
  const revisions = [...t.history ?? [],t];
  const history = revisions.map(h => [h.at,ui('第{0}版',h.revision),ui(states[h.state]),
    h.reason,...h.evidence_refs ?? []].join(' · '));
  const links = t.links.map(({key,ref,gap,source}) => ({key,title:[name(ui,ref),source?.path,gap && explain(gap,ui)].filter(Boolean).join(' · ')}));
  const meta = [t.topic_id,ui('第{0}版',t.revision),ui(kinds[t.kind]),ui(states[t.state]),
    ...facts(ui,t,{decider:'判断',investigator:'調査',review_on:'点検',checkpoint:'点検機会'}).map(pair => pair.join(' '))].join(' · ');
  const later = t.classification === 'later' && t.kind === 'investigation';
  const actionCode = later ? 'investigate_later' : t.classification;
  // Search the recorded facts. Rendered headings and action labels are not evidence.
  const {ref:resumeRef,...resume} = t.resume ?? {};
  const terms = [t.topic_id,t.question,t.kind,t.state,t.decider,t.investigator,t.review_on,t.checkpoint,
    ...Object.keys({...summaryFields,...detailFields}).flatMap(key => t[key] ?? []),
    ...Object.values(resume),...refTerms(resumeRef),
    ...revisions.flatMap(h => [h.at,h.revision,h.state,h.reason,...h.evidence_refs ?? []]),
    ...t.links.flatMap(({ref,source}) => [...refTerms(ref),source?.path])].filter(Boolean).join(' ');
  const summary = facts(ui,t,summaryFields);
  const details = facts(ui,t,detailFields);
  if (t.resume) details.push([ui('再開条件'),stage(ui,t.resume)]);
  return {id:t.topic_id,actionCode,action:ui(later ? '後で調べる' : actions[t.classification]),question:t.question,meta,terms,
    flags:[...t.flags,...t.gaps].map(code => explain(code,ui)),summary,details,history,links};
}

function sharedWait(t,ui) {
  const investigation = t.kind === 'investigation' || t.state === 'investigating';
  const owner = investigation ? t.investigator : t.decider;
  const title = ui(investigation ? '{0}　共通の先行調査' : '{0}　共通の先行判断',t.scope);
  const meta = [t.topic_id,ui('第{0}版',t.revision),ui(states[t.state]),owner ? ui(investigation ? '調査 {0}' : '判断 {0}',owner) : ui(labels.unassigned),
    t.resume ? ui('再開条件 {0}',stage(ui,t.resume)) : ui('再開条件の指定なし'),
    ...facts(ui,t,{waiting_for:'先に必要な判断',review_on:'点検日',checkpoint:'点検機会'}).map(pair => pair.join(' '))].join(' · ');
  const work = t.tasks.map(task => [task.topic_id, facts(ui,task,{blocks:'止まる作業',can_continue:'進められる作業'})
    .map(pair => pair.join('　')).join(' ／ ') || ui('作業範囲の記載なし')]);
  return {id:t.topic_id,title,meta,work};
}

export function topicView(result,ui = language().ui) {
  const {query,total,offset,entries,next,gaps,problems} = result;
  const scope = [stage(ui,query),total == null ? ui('総数不明') : ui('該当 {0}件',total),
    entries.length && ui('{0}〜{1}件目',offset + 1,offset + entries.length)].filter(Boolean).join(' · ');
  return {scope,identity:result.topic_fingerprint,caveat:ui('この一覧は承認や検証の証拠には使えません。'),
    warnings:[...gaps.map(code => explain(code,ui)),...problems.map(p => [p.source,p.topic_id,explain(p.code,ui)].filter(Boolean).join(' · '))],
    shared:(result.shared_waits ?? []).map(t => sharedWait(t,ui)),items:entries.map(t => item(t,ui)),next:next && JSON.stringify(next)};
}
