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
const explain = code => labels[code] ?? code;
const facts = (t,fields) => Object.entries(fields).filter(([k]) => t[k]?.length)
  .map(([k,label]) => [label,Array.isArray(t[k]) ? t[k].join('、') : t[k]]);
const stage = ({operation,namespace,layer,path,completed,topic_id,ticket,ref}) =>
  [stages[operation],namespace,layer,path,completed,topic_id,ticket,ref && name(ref)].filter(Boolean).join(' / ');
const name = ref => [ref.namespace,ref.model,ref.kind,ref.artifact_id,ref.item_id,
  ref.observed_revision && '第' + ref.observed_revision + '版'].filter(Boolean).join(' / ');

function item(t) {
  const summary = facts(t,{comparison:'結果の違い',recommendation:'推奨と理由',tradeoff:'最大の不利益',
    waiting_for:'先に必要な判断',blocks:'止まる作業',can_continue:'進められる作業'});
  const details = facts(t,{scope:'適用範囲',origin:'依頼元',source:'論点の正本',proposal_origin:'原案の出所',
    changeability:'変更の可否',recovery:'復旧方法',affected:'影響先',counterevidence:'反証・未確認事項',
    depends_on:'先行する判断',related:'関連のみ',split_from:'分割元',merged_from:'統合元',replaces:'置換元',tickets:'チケット'});
  if (t.resume) details.push(['再開条件',stage(t.resume)]);
  const history = [...t.history ?? [],t].map(h => [h.at,'第' + h.revision + '版',states[h.state],
    h.reason,...h.evidence_refs ?? []].join(' · '));
  const links = t.links.map(({key,ref,gap,source}) => ({key,title:[name(ref),source?.path,gap && explain(gap)].filter(Boolean).join(' · ')}));
  const meta = [t.topic_id,'第' + t.revision + '版',kinds[t.kind],states[t.state],
    ...facts(t,{decider:'判断',investigator:'調査',review_on:'点検',checkpoint:'点検機会'}).map(pair => pair.join(' '))].join(' · ');
  const action = t.classification === 'later' && t.kind === 'investigation' ? '後で調べる' : actions[t.classification];
  return {id:t.topic_id,action,question:t.question,meta,
    flags:[...t.flags,...t.gaps].map(explain),summary,details,history,links};
}

function sharedWait(t) {
  const investigation = t.kind === 'investigation' || t.state === 'investigating';
  const owner = investigation ? t.investigator : t.decider;
  const title = t.scope + '　' + (investigation ? '共通の先行調査' : '共通の先行判断');
  const meta = [t.topic_id,'第' + t.revision + '版',states[t.state],owner ? (investigation ? '調査 ' : '判断 ') + owner : labels.unassigned,
    t.resume ? '再開条件 ' + stage(t.resume) : '再開条件の指定なし',
    ...facts(t,{waiting_for:'先に必要な判断',review_on:'点検日',checkpoint:'点検機会'}).map(pair => pair.join(' '))].join(' · ');
  const work = t.tasks.map(task => [task.topic_id, facts(task,{blocks:'止まる作業',can_continue:'進められる作業'})
    .map(pair => pair.join('　')).join(' ／ ') || '作業範囲の記載なし']);
  return {id:t.topic_id,title,meta,work};
}

export function topicView(result) {
  const {query,total,offset,entries,next,gaps,problems} = result;
  const scope = [stage(query),total == null ? '総数不明' : '該当 ' + total + '件',
    entries.length && (offset + 1) + '〜' + (offset + entries.length) + '件目'].filter(Boolean).join(' · ');
  return {scope,identity:result.topic_fingerprint,caveat:'この一覧は承認や検証の証拠には使えません。',
    warnings:[...gaps.map(explain),...problems.map(p => [p.source,p.topic_id,explain(p.code)].filter(Boolean).join(' · '))],
    shared:(result.shared_waits ?? []).map(sharedWait),items:entries.map(item),next:next && JSON.stringify(next)};
}
