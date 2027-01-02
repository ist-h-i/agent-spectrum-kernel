import { createHash } from 'node:crypto';
import { date, name, requireValue } from './sources.mjs';
import { escapeHtml, language } from './language.mjs';

// One event is one unit, even when two people worked on it. Contributions are
// distinct event IDs per person and role, never additive across groups.
export function view({project,events,graphs}, {format='json',period='month',from,to,feature,person,importance,locale}={}) {
  requireValue(['json','html'].includes(format) && ['month','day'].includes(period),'Invalid view options');
  if (from !== undefined) date(from);
  if (to !== undefined) date(to);
  requireValue(!from || !to || from <= to,'Invalid date range');
  for (const value of [feature,person,importance]) if (value !== undefined) name(value);
  const filtered = !!(person || feature || importance);
  const result = {project,query:{period,from,to,feature,person,importance},events:[],
    opening_waiting:null,periods:[],contributions:[],graphs:filtered ? null : graphs.filter(g => {
      const day = g.recorded_at.slice(0,10);
      return (!from || day >= from) && (!to || day <= to);
    })};
  // Filtering out a later resolution would manufacture a pending decision.
  // Reconstruct project-wide balances only for unfiltered chronological views.
  const waiting = new Map(), groups = new Map();
  let observed = false;
  const balance = () => observed ? [...waiting.values()] : null;
  for (const e of events.toSorted((a,b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))) {
    const day = e.at.slice(0,10);
    if (to && day > to) break;
    const prior = from && day < from;
    if (!filtered && !prior && !result.events.length) result.opening_waiting = balance();
    if (!filtered && e.topic) {
      const {topic_id,state,revision} = e.topic;
      observed = true;
      if (state === 'waiting' && e.topic.kind !== 'investigation') waiting.set(topic_id,{id:e.id,topic_id,revision});
      else waiting.delete(topic_id);
    }
    if (prior || (feature && feature !== e.feature) || (importance && importance !== e.importance)) continue;
    const people = (e.people ?? []).filter(p => !person || p.name === person);
    if (person && !people.length) continue;
    const row = {...e,people};
    if (person) delete row.summary;
    if (person && e.topic) {
      const {topic_id,state,revision} = e.topic;
      row.topic = {topic_id,state,revision};
      if (e.human) row.human = {outcome:e.human.outcome,ref:e.human.ref};
    }
    result.events.push(row);
    const bucket = day.slice(0,period === 'day' ? 10 : 7);
    if (result.periods.at(-1)?.period !== bucket) result.periods.push({period:bucket,count:0,ids:[]});
    const current = result.periods.at(-1);
    current.ids.push(e.id);
    current.count++;
    current.waiting = observed ? waiting.size : null;
    for (const {name=null,role=null} of people.length ? people : [{}]) {
      const key = JSON.stringify([bucket,e.feature,e.importance,name,role]);
      if (!groups.has(key)) groups.set(key,{period:bucket,feature:e.feature ?? null,importance:e.importance ?? null,name,role,ids:[]});
      const {ids} = groups.get(key);
      if (ids.at(-1) !== e.id) ids.push(e.id);
    }
  }
  if (!filtered && !result.events.length) result.opening_waiting = balance();
  result.contributions = [...groups.values()];
  return format === 'html' ? render(result,locale) : JSON.stringify(result,null,2);
}

const css = `*{box-sizing:border-box}body{margin:auto;max-width:68rem;padding:3vw;background:#f6f8f8;color:#182731;font:1rem/1.6 system-ui,sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
h1,h2{line-height:1.35;margin:1.4em 0 .5em}h1{font-size:1.8rem;margin-top:.4em}h2{font-size:1.3rem}
p,small{color:#455d69}small{display:block;font-size:.9rem}a,summary{color:#056661}
.scroll{overflow:auto}table{width:100%;border-collapse:collapse;background:white;text-align:left}
td,th{padding:.6rem .8rem;border-bottom:1px solid #d7e1e2;min-width:6.5rem;max-width:18rem}
thead{background:#ddf3ee;color:#124f4e}.bar{display:flex;align-items:center;gap:.5rem;min-width:7rem}
svg{background:#e7eeee;fill:#056661;flex:auto;min-width:0}b{min-width:3ch;text-align:right}
details{padding:.35rem 0}summary{cursor:pointer}pre{white-space:pre-wrap;background:white;padding:.8rem}
:focus-visible,:target{outline:3px solid #a34f00;outline-offset:-3px}
.hint{display:none}@media(max-width:38rem){.hint{display:block}td,th{padding:.5rem;min-width:5.6rem}.bar{min-width:5.1rem;display:block}}`;

function render({project,query,periods,opening_waiting,contributions,graphs,events}, {lang,ui}=language()) {
  const text = (key,...args) => escapeHtml(ui(key,...args));
  const esc = value => escapeHtml(value ?? ui('不明'));
  const details = (label,value) => `<details><summary>${esc(label)}</summary><pre>${esc(JSON.stringify(value,null,2))}</pre></details>`;
  const chart = (rows,get) => {
    const max = rows.reduce((n,r) => Math.max(n,get(r) ?? 0),1);
    return r => get(r) == null ? text('不明') : `<span class="bar"><svg aria-hidden="true" width="100%" height="10"><rect width="${get(r)*100/max}%" height="10"/></svg><b>${get(r)}</b></span>`;
  };
  function table(title,labels,rows) {
    if (!rows.length) return `<p>${text('該当する記録がありません。')}</p>`;
    return `<div class="scroll" tabindex="0" role="region" aria-label="${text(title)}"><table aria-label="${text(title)}">
      <thead><tr>${labels.map(s => '<th scope="col">'+text(s)+'</th>').join('')}</tr></thead>
      <tbody>${rows.map(([first,...cells]) => `<tr><th scope="row">${first}</th>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  const {from,to,feature,importance,person,period} = query;
  const digest = createHash('sha256').update(css).digest('base64');
  const activity = chart(periods,p => p.count), waiting = chart(periods,p => p.waiting);
  const work = chart(contributions,c => c.ids.length);
  const count = items => items.length || null;
  const models = chart(graphs ?? [],g => g.gaps.length ? count(g.models) : g.models.length);
  const links = chart(graphs ?? [],g => g.gaps.length ? count(g.dependencies) : g.dependencies.length);
  const index = new Map(events.map((e,i) => [e.id,i]));
  const refs = ids => ids.map(id => `<a href="#event-${index.get(id)}">${esc(id)}</a>`).join(' ');
  return `<!doctype html>
<html lang="${esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'sha256-${digest}'; base-uri 'none'; form-action 'none'">
<title>${text('{0} の開発履歴',project)}</title><style>${css}</style></head>
<body><main><h1>${text('{0} の開発履歴',project)}</h1>
<p>${text('{0} 〜 {1}（UTC・{2}）',from ?? ui('記録開始'),to ?? ui('最新の記録'),ui(period === 'day' ? '日別' : '月別'))}
${feature ? '　'+text('機能　{0}',feature) : ''}${importance ? '　'+text('重要度　{0}',importance) : ''}${person ? '　'+text('関与者　{0}',person) : ''}</p>
<h2>${text('開発の記録　{0}件',events.length)}</h2>
<p>${text('記録がある期間だけを表示します。棒は列ごとに最大値を基準にしています。')}<span class="hint">${text('表は横にスクロールできます。')}</span></p>
${graphs ? `<p>${text('判断待ちは各期間の最後の記録時点で回答を待っている論点数です。')}</p>
${opening_waiting ? details(ui('開始前からの判断待ち　{0}件',opening_waiting.length),opening_waiting) : ''}` :
`<p>${text('絞り込み中は、プロジェクト全体の判断待ちとモデルの推移を省きます。')}</p>`}
${table('開発の記録',['期間','記録数',...graphs ? ['判断待ち'] : [],'記録ID'],periods.map(p =>
  [esc(p.period),activity(p),...graphs ? [waiting(p)] : [],refs(p.ids)]))}
<h2>${text('機能別の関わり')}</h2>
<p>${text('当時の重要度と役割で分け、同じ記録を各行で一度だけ数えます。共同作業は複数の行に含まれます。')}</p>
${table('関わり',['期間','機能・重要度','関与者・役割','記録数','記録ID'],contributions.map(c =>
  [esc(c.period),esc(c.feature)+'<small>'+esc(c.importance)+'</small>',esc(c.name)+'<small>'+esc(c.role)+'</small>',work(c),refs(c.ids)]))}
${graphs ? `<h2>${text('モデルの規模と依存関係')}</h2><p>${text('提案中のモデルや古い版への直接参照も数えます。不足がある場合は、確認できた件数を示し、該当の記録がなければ不明と表示します。')}</p>
${table('モデルの推移',['保存日時（UTC）','モデル数','直接参照数','不足・出典'],graphs.map((g,i) =>
  [esc(g.recorded_at),models(g),links(g),`${g.gaps.map(esc).join(' ')} <a href="#graph-${i}">${text('保存内容 {0}',i+1)}</a>`]))}` : ''}
<h2>${text('元の記録')}</h2>
${events.map((e,i) => `<div id="event-${i}">${details([e.id,e.at,e.kind].join('　'),e)}</div>`).join('')}
${(graphs ?? []).map((g,i) => `<div id="graph-${i}">${details(ui('保存内容 {0}',i+1)+'　'+g.recorded_at,g)}</div>`).join('')}
</main></body></html>`;
}
