import { createHash } from 'node:crypto';

const digest = value => createHash('sha256').update(value).digest('base64');
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;');
const productNames = {orders:'受注管理',settlement:'決済',catalog:'商品管理',shipping:'出荷'};
const fields = {billing:'請求',data:'データ処理',platform:'基盤',workflow:'業務フロー',unknown:'未確認'};
const roles = {business:'業務担当',technical:'技術担当',operations:'運用担当'};
const phases = {pilot:'試作中',live:'稼働中',retiring:'縮小中',unknown:'稼働状況不明'};
const usage = {observed:'利用を確認',none_observed:'期間内の利用なし',unknown:'利用状況不明'};
const impacts = {customers:'利用者',operations:'運用担当',both:'利用者と運用担当',unknown:'未確認'};
const dispositions = {risk_accepted:'リスク受容',declined:'対応見送り',adopted:'採用'};
const changes = {scope:'対象範囲',decision:'判断',implementation:'実装',verification:'検証',unknown:'種類不明'};
const status = {before_joining:'参加前',missing:'記録なし',partial:'一部欠測',observed:'記録あり'};
const actions = {
  specialist:['専門家の短期支援と副担当育成','相談が集中すると専門判断の待ち時間が延びるおそれがあります。資料不足が原因なら先に補い、別の相談先で解決できれば支援の必要性を見直します。'],
  customer:['顧客との決裁調整','回答予定が分からないままでは、顧客の判断を要する作業の見通しが立ちません。依頼内容を点検し、決裁日が決まったら再確認します。この待ちだけでは増員の根拠になりません。'],
  staff:['実装要員の追加','着手可能な作業が複数期にわたって増えています。見送ると積み残しが増えるおそれがあります。一時的な集中なら、優先度の調整で不足を解消できるか確認します。'],
  scope:['増員を見送り、対象を再検討','稼働段階、残りの期間、利用実績を踏まえ、必要な作業を絞る案です。延期が運用や利用者に及ぼす影響を確認し、利用期間が延びる場合は見直します。'],
  loan:['期限付き応援','応援を見送れば、他製品の作業が遅れる可能性があります。支援先で必要な専門性と期間を確認し、元の製品で当番や需要が変われば呼び戻しを検討します。'],
  hold:['判断保留','記録や前提を確認してから再検討します。待ちが続く作業は代替の相談先を確認してください。'],
};
const actionLabels = {specialist:'専門家の支援',staff:'要員の追加',customer:'顧客との調整',loan:'期限付き応援',scope:'対象の見直し',hold:'判断保留'};
const reasons = {customer:'顧客回答',specialist:'専門判断',internal:'社内判断',unknown:'未確認'};
const stages = {new:'未整理',deferred:'保留中',investigating:'調査中',waiting:'回答待ち',decided:'決定済み',
  withdrawn:'取り下げ',reopened:'再検討',pending_reflection:'反映待ち',approval_unknown:'承認範囲不明',unconfirmed:'根拠未確認'};
const effects = {duty_gap:'当番の不足',demand_increase:'需要の増加',review_delay:'レビューの遅れ',none_observed:'観測なし',unknown:'未確認'};
const decisions = {hold:'判断保留',continue:'継続',adjust:'修正',withdraw:'撤回'};
const expected = {reduce_wait:'待ち件数を減らす',reduce_backlog:'滞留を減らす',free_capacity:'工数を確保する'};
const gaps = {observation:'未決事項の状況を確認できません。最新の記録を確認してください。',period:'計画担当に対象期間・単位・版・需要を確認',specialty:'技術担当に専門分野を確認',
  usage:'運用担当に利用の記録を確認',context:'製品責任者に稼働段階・残りの期間・影響先を確認',trend:'計画担当に同じ条件で3期続けて需要が増えたかを確認',
  capacity:'運用担当に稼働工数と当番を確認',alternate:'運用担当に代替要員を確認',recall:'運用担当に応援期限と呼び戻し条件を確認'};
const count = (n,unit='件')=>n == null ? '未確認' : `<span class="quantity">${n}${unit}</span>`;
const coverage = c=>c ? c.total ? c.current+'/'+c.total : '対象なし' : '未計測';
const title = p => escape(Object.hasOwn(productNames,p.product_id) ? productNames[p.product_id] : p.product_id);
const causes = s => (s.topics ?? []).filter(t=>t.state==='waiting')
  .map(t=>reasons[t.reason_code]+' '+count(t.waiting_days,'日')).join('・');
const jobNames = {save:'保存',restore:'復元',ui:'画面',publish:'公開'};
function blocked(s) {
  const topics = (s.topics ?? []).filter(t=>t.blocks?.length);
  return topics.slice(0,3).map(t=>{
    const why = t.reason_code==='unknown' ? stages[t.stage]
      : reasons[t.reason_code]+(t.stage==='waiting' ? '待ち' : '・'+stages[t.stage]);
    const jobs = t.blocks.slice(0,3).map(id=>Object.hasOwn(jobNames,id) ? jobNames[id] : escape(id));
    return `<small>${why}　${jobs.join('・')}${t.blocks.length>3?' ほか'+(t.blocks.length-3)+'件':''}</small>`;
  }).join('') + (topics.length>3 ? '<small>ほかの理由は根拠を参照</small>' : '');
}

function tracking(current,previous) {
  const c=current.coverage;
  if (!c?.retained) return '追跡 '+coverage(c)+(previous ? '　前回と比較不可' : '');
  const split=c.added.total || c.retained.total!==previous.coverage.total;
  return '追跡 '+coverage(previous.coverage)+' → '+coverage(c)
    +(split ? '<br>既存 '+coverage(c.retained)+'　新規 '+coverage(c.added) : '');
}

function capacityDetails(p) {
  const c=p.capacity;
  if (!c) return '<p>確保工数を確認できません。</p>';
  const calculation=c.basis==='gross'
    ? count(c.days,'人日')+' − '+count(c.deductions,'人日')+' ＝ '+count(p.available,'人日')
    : count(p.available,'人日')+'（控除済み）';
  return `<p>次期の確保工数　${calculation}<br>兼務 ${count(c.shared,'人日')}、当番 ${count(c.duty,'人日')}、育成 ${count(c.training,'人日')}、最低体制 ${count(c.minimum,'人日')}</p>`;
}

function withdrawals(p,asOf) {
  return p.paused.map(action=>{
    const r=p.reviews.findLast(entry=>entry.action===action && entry.recorded_decision);
    const state=r.recorded_decision==='withdraw' ? '撤回済み' : '保留';
    return `<small class="notice">${actionLabels[action]}は${r.to===asOf?'同日':r.to+'に'}${state}<br>副作用の候補　${effects[r.effect]}</small>`;
  }).join('');
}

function details(p,i,withdrawalNotice) {
  const current = p.series.at(-1), change = current.change, operation=current.operation;
  return `<dialog id="info-${i}" aria-labelledby="name-${i}">
    <button class="close" autofocus>一覧へ戻る</button>
    <h2 id="name-${i}">${title(p)}の支援判断</h2>
    ${withdrawalNotice}
    ${operation ? `<p>${current.as_of}　${phases[operation.phase]}　計画の残り ${count(operation.remaining_days,'日')}<br>${usage[operation.usage]}${operation.usage_ref?'（'+escape(operation.usage_ref)+'）':''}　影響先　${impacts[operation.impact]}</p>` : ''}
    ${p.actions.map(a=>`<h3>${actions[a][0]}</h3><p>${actions[a][1]}</p>`).join('')}
    ${p.gaps.map(g=>`<p class="notice">${gaps[g]}</p>`).join('')}
    <p>次期 ${count(p.period_days,'日間')}　${fields[p.specialty]}　代替の相談先 ${roles[p.alternate] ?? '未確認'}</p>
    ${p.loan ? `<p>代替体制の根拠 ${escape(p.loan.backup_ref)}<br>応援期限 ${p.loan.return_by}　呼び戻し条件 ${effects[p.loan.recall]}　元の製品への影響 ${effects[p.loan.impact]}</p>` : ''}
    <h3>次期の工数を見積もった根拠</h3>
    ${p.demand.map(row=>`<p>${row.as_of}　${row.valid ? escape(row.scope)+'・'+count(row.period_days,'日間')+'　着手可能 '+count(row.ready,'人日') : '比較できる記録がありません'}</p>`).join('')}
    ${capacityDetails(p)}
    <h3>重要業務と待ち状況の推移</h3>
    ${p.series.map(s=>`<p><strong>${s.as_of}</strong>　${status[s.status]}　追跡 ${coverage(s.coverage)}　回答待ち ${count(s.waiting)}　停止作業 ${count(s.blocked_work)}
      ${s.coverage?.retained ? `<br>既存 ${coverage(s.coverage.retained)}　新規 ${coverage(s.coverage.added)}` : ''}
      ${s.coverage ? `<br>未登録 ${count(s.coverage.unregistered.length)}　旧版 ${count(s.coverage.stale.length)}　参照切れ ${count(s.coverage.broken.length)}　確認不能 ${count(s.coverage.unknown.length)}　対象外 ${count(s.coverage.excluded.length)}` : ''}</p>`).join('')}
    <h3>${current.as_of} の根拠と論点</h3>
    ${!p.fresh ? '<p>'+gaps.observation+'</p>' : ''}
    <p>${change ? `${changes[change.kind]}の変更 ${escape(change.ref)}　${roles[change.role]}　引き継ぎ後の根拠 ${{found:'確認済み',missed:'未到達',unknown:'不明'}[change.handoff]}` : '変更記録は未確認です。'}</p>
    ${current.coverage ? `<details><summary>重要業務の根拠と確認例</summary>
      ${current.coverage.links.map(l=>`<p>${escape(l.id)}　${escape(l.evidence_ref)}　${escape(l.check_ref)}</p>`).join('')}
      ${current.coverage.stale.map(l=>`<p>${escape(l.id)}　参照は第${l.observed_revision}版。最初のずれを${l.since}に確認</p>`).join('')}
      ${current.coverage.unregistered.length ? '<p>未登録　'+current.coverage.unregistered.map(escape).join('、')+'</p>' : ''}</details>` : ''}
    ${current.topics?.length ? current.topics.map(t=>`<p>${escape(t.topic_id)} 第${t.revision}版　${stages[t.stage]}
      ${dispositions[t.disposition] ?? ''}
      ${t.state==='waiting' ? reasons[t.reason_code]+' '+count(t.waiting_days,'日') : t.blocks?.length ? reasons[t.reason_code] : ''}
      ${t.review_on ? (t.review_due?'　点検の時期です　':'　点検日 ')+t.review_on : ''}${t.evidence_ref ? '　根拠 '+escape(t.evidence_ref) : ''}
      ${t.blocks===null ? '<br>停止作業は未確認です。' : t.blocks.length ? '<br>停止作業　'+t.blocks.map(escape).join('、') : ''}</p>`).join('') : current.topics && p.fresh ? '登録された論点はありません。' : '論点を取得できません。'}
    <h3>支援の見直し</h3>
    ${p.reviews.length ? p.reviews.map(r=>r.recorded_decision===null
      ? `<p>${r.from}から　${actions[r.action][0]}で${expected[r.expected]}<br>採択 ${escape(r.selection_ref)}　見直し予定日 ${r.to}<br>見直し結果は未記録です。</p>`
      : `<p>${r.from} 〜 ${r.to}　<strong>記録された判断　${decisions[r.recorded_decision]}</strong><br>
      ${actions[r.action][0]}で${expected[r.expected]}<br>
      ${r.comparable ? '回答待ち '+r.waiting.map(n=>count(n)).join(' → ')+'　着手可能 '+r.ready.map(n=>count(n,'人日')).join(' → ') : '期間や前提がそろわず比較できません。'}<br>
      副作用の候補　${effects[r.effect]}<br>採択 ${escape(r.selection_ref)}　見直し ${escape(r.review_ref)}</p>`).join('') : '見直しの記録はありません。'}
    <p class="note">支援と変化の因果関係は未確認です。</p></dialog>`;
}

const css = `
*{box-sizing:border-box}body{margin:0;background:#f5f7fa;color:#17314b;font:100%/1.65 system-ui,sans-serif;overflow-wrap:anywhere}
main{max-width:88rem;margin:auto;padding:clamp(.8rem,2vw,2rem)}h1,h2,h3,p{margin:.25rem 0 .7rem}
header{display:flex;flex-wrap:wrap;align-items:baseline;gap:.2rem 1.2rem;padding-top:.65rem;border-top:4px solid #00665d}
header h1{order:-1}header p{flex:1 1 19rem}summary{color:#124f80;cursor:pointer;padding:.6rem 0}
h1{font-size:1.75rem;line-height:1.4}h2{font-size:1.3rem}h3{font-size:1.05rem}
header strong,header span,time,.quantity{display:inline-block;max-width:100%}h1,h2,h3,.option{text-wrap:balance}
.note,small,dt{color:#485e72}.note{font-size:.95rem}header strong,.option{color:#005f58}
nav,.listhead{display:flex;align-items:center;gap:.75rem;flex-wrap:wrap}nav{margin:.8rem 0 1rem}
label{display:grid;gap:.2rem;max-width:100%;min-width:0}input,select,button{font:inherit;min-width:0;max-width:100%;padding:.5rem .65rem;border-radius:.4rem;border:1px solid #7f91a4;background:white;color:inherit}
button{background:#eef5ff;color:#134579;border-color:#a1bbd3;cursor:pointer;white-space:normal;overflow-wrap:anywhere}button:hover{background:#dcecff}
button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #9e4600;outline-offset:3px}
nav button{align-self:end}.listhead{justify-content:space-between}.row{background:white;border-top:1px solid #d2dce5;padding:1rem;display:grid;grid-template-columns:1fr 1.1fr 1.45fr 1.6fr auto;align-items:center;gap:1rem}
.row>*{min-width:0}.row h3,dl,dd,.listhead h2{margin:0}dd{font-variant-numeric:tabular-nums}dt{font-size:.9rem}small{display:block}.option{font-weight:700}
.listhead{margin-bottom:.5rem}.notice{color:#89420c}.row small{font-size:.9rem}span.phase{display:inline-block;font-size:.85rem;font-weight:500;background:#edf2f8;color:#354e66;padding:.08rem .35rem;border-radius:.25rem}
dialog{padding:1.25rem;width:min(42rem,96vw);max-height:90vh;border:0;border-radius:.7rem;color:inherit;overscroll-behavior:contain}
dialog h2{margin-top:1rem}dialog h3{border-top:1px solid #d2dce5;padding-top:.75rem;margin-top:1rem}
dialog::backdrop{background:#16304d66}[hidden]{display:none!important}
@media(max-width:62rem){.row{grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:.6rem}.row button{justify-self:start}}
@media(max-width:40rem){.row{grid-template-columns:minmax(0,1fr);gap:.65rem;padding:.8rem}nav label,nav input,nav select{width:100%}dialog{padding:1rem}h1{font-size:1.45rem;margin-bottom:.2rem}nav{margin-top:0;gap:.4rem}.listhead{gap:.15rem}}
`;

const script = `
const rows = [...document.querySelectorAll('.row')];
const query = document.querySelector('#query'), action = document.querySelector('#action');
function filter() {
  let visible = 0;
  for (const row of rows) {
    row.hidden = !row.dataset.search.includes(query.value.trim()) || (action.value !== '' && !row.dataset.actions.split(' ').includes(action.value));
    if (!row.hidden) visible++;
  }
  document.querySelector('#results').textContent = visible ? visible + '製品' : rows.length ? '該当する製品はありません' : '閲覧範囲に製品の記録がありません';
}
for (const row of rows) {
  const button = row.querySelector('button');
  const dialog = document.getElementById(button.getAttribute('aria-controls'));
  button.onclick = () => { dialog.showModal(); dialog.scrollTop = 0; };
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.onclose = () => button.focus();
}
query.oninput = action.onchange = filter;
document.querySelector('#reset').onclick = () => { query.value = action.value = ''; filter(); query.focus(); };
filter();
`;

export function supportHtml(report) {
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest(script)}'; style-src 'sha256-${digest(css)}'; base-uri 'none'; form-action 'none'">
<title>製品別の支援候補</title><style>${css}</style></head><body><main>
<header><h1><span>製品別の</span><span>支援候補</span></h1><strong>基準日 <time>${report.as_of}</time></strong>
<p class="note">架空の製品を使った演習です。配置や個人評価は行いません。</p></header>
<nav aria-label="製品の絞り込み"><label>製品・専門分野<input type="search" id="query"></label>
<label>支援候補<select id="action"><option value="">すべて</option>
${Object.entries(actionLabels).map(([key,name])=>`<option value="${key}">${name}</option>`).join('')}</select></label>
<button id="reset">条件をクリア</button></nav>
<div class="listhead"><h2 id="results" role="status"></h2><span class="note">追跡範囲は根拠と確認例をたどれる重要業務の数です。</span></div>
${report.products.map((p,i)=>{
    const last=p.series.at(-1), s=last.as_of===report.as_of ? last : {};
    const withdrawalNotice=withdrawals(p,report.as_of);
    return `<article class="row" data-search="${title(p)} ${fields[p.specialty]} ${escape(p.product_id)}" data-actions="${p.actions.join(' ')}">
    <div><h3>${title(p)} <span class="phase">${s.operation ? phases[s.operation.phase] : '一部未確認'}</span></h3><small>${fields[p.specialty]}　${tracking(s,p.series.at(-2))}</small><small>代替の相談先　${roles[p.alternate] ?? '未確認'}</small></div>
    <dl><dt>回答待ち</dt><dd>${count(s.waiting)}　${causes(s)}<small>停止作業 ${count(s.blocked_work)}</small>${blocked(s)}</dd></dl>
    <dl><dt>次期の着手可能量と確保工数</dt><dd>${count(p.ready,'人日')} ／ ${count(p.available,'人日')}
      ${p.shortfall > 0 ? '<small>不足 '+count(p.shortfall,'人日')+'</small>' : ''}</dd></dl>
    <div><div class="option">${p.actions.map(a=>actions[a][0]).join('・')}</div>
      ${p.loan ? `<small>${p.loan.return_by}まで　${effects[p.loan.recall]}で呼び戻し</small>` : ''}
      ${withdrawalNotice}${p.gaps.map(g=>`<small>${gaps[g]}</small>`).join('')}</div>
    <button aria-controls="info-${i}" aria-haspopup="dialog" aria-label="${title(p)}の根拠を見る">根拠を見る</button></article>
    ${details(p,i,withdrawalNotice)}`;
  }).join('')}</main><script>${script}</script></body></html>`;
}
