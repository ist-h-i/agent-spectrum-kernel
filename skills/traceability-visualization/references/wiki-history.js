// Shared observation model. A saved structure is a point in time. An activity
// count is a set of records in an interval. Do not turn one into the other.
const metrics={events:ui('開発記録'),topics:ui('未決の論点'),waiting:ui('判断待ち'),models:ui('モデル数'),refs:ui('モデル間の参照'),issues:ui('GitHub Issue参照先'),prs:ui('PR参照先')};
const groupsBy={area:ui('領域'),feature:ui('機能'),role:ui('役割'),importance:ui('重要度'),time:ui('期間')};
const events=timeline.events, snapshots=timeline.snapshots;
const structural=k=>k==='models'||k==='refs';
const current={
  models:models.map(i=>nodes[i].ref),
  refs:edges.filter(e=>e.via).map(e=>({a:models.indexOf(e.a),b:models.indexOf(e.b),via:e.via,status:e.revision})),
  partial:!!gaps.length,
};
const times=[...events.map(e=>e.at),...snapshots.map(s=>s.at)].sort();
const first=timeline.from||times[0]?.slice(0,10), last=timeline.to||times.at(-1)?.slice(0,10)||first;
const days=(Date.parse(last)-Date.parse(first))/86400000;
const interval=timeline.period || (days<=1?'hour':days<=45?'day':'month');
const digits={hour:13,day:10,month:7}[interval];
const stamp=at=>at.slice(0,digits);
const bins=[];
let rangeWarning;
if(first && last){
  const start=interval==='hour'&&!timeline.from&&times.length?times[0]:first;
  const end=interval==='hour'?(timeline.to?last+'T23':times.at(-1)||last+'T23'):last;
  const date=new Date(start);
  date.setUTCMinutes(0,0,0);
  if(interval==='month')date.setUTCDate(1);
  while(stamp(date.toISOString())<=stamp(end)&&bins.length<1000){
    bins.push(stamp(date.toISOString()));
    if(interval==='month')date.setUTCMonth(date.getUTCMonth()+1);
    else date.setUTCHours(date.getUTCHours()+(interval==='day'?24:1));
  }
  if(stamp(date.toISOString())<=stamp(end))rangeWarning=ui('先頭の1,000区間を表示中。ほかの期間は区切りを広げるか期間を絞って生成してください。');
}
const periodName=b=>!b?ui('未観測'):interval==='hour'?ui('{0}時',b.replace('T',' ')):b;
const shortDate=(b,i)=>interval==='hour'?(i===0||b.endsWith('T00')?b.slice(5,10).replace('-','/')+' ':'')+ui('{0}時',b.slice(-2)):
  interval==='day'?b.slice(5).replace('-','/'):b.slice(2).replace('-','/');
const dateTime=s=>s.slice(0,19).replace('T',' ');
const snapshotLabel=s=>s===current?ui('今回の入力'):dateTime(s.at);
const defaultRange=()=>({lo:0,hi:Math.max(bins.length-1,0)});
const byBin=new Map(bins.map((b,i)=>[b,i]));
const atBin=o=>byBin.get(stamp(o.at));
const inRange=o=>atBin(o)>=state.lo && atBin(o)<=state.hi;
function rangeName(compact=false){
  const range=(start,end)=>ui('{0} 〜 {1}',start,compact&&start.slice(0,5)===end.slice(0,5)?end.slice(5):end);
  const a=bins[state.lo],b=bins[state.hi];
  if(!a)return ui('未観測');
  if(interval==='month'&&(timeline.from||timeline.to)){
    const start=a===timeline.from?.slice(0,7)?timeline.from:a+'-01';
    const next=new Date(b+'-01');
    next.setUTCMonth(next.getUTCMonth()+1,0);
    const end=b===timeline.to?.slice(0,7)?timeline.to:next.toISOString().slice(0,10);
    return start===end?start:range(start,end);
  }
  if(a===b)return periodName(a);
  return range(periodName(a),a.slice(0,10)===b.slice(0,10)?ui('{0}時',b.slice(11)):periodName(b));
}
const observed=new Set(events.map(atBin));
const defaultMetric=()=>events.length?'events':'models';
const peopleOf=e=>e.people?.length?e.people:[{name:null,role:null}];
const variants=values=>[undefined,...unique(values.filter(Boolean)).sort((a,b)=>a.localeCompare(b,document.documentElement.lang)),...(values.some(v=>!v)?[null]:[])];
const choices={
  person:variants(events.flatMap(e=>peopleOf(e).map(p=>p.name))),
  role:variants(events.flatMap(e=>peopleOf(e).map(p=>p.role))),
  importance:variants([...events,...timeline.opening].map(e=>e.importance)),feature:variants([...events,...timeline.opening].map(e=>e.feature))
};
const axes={person:[ui('開発者'),'people'],role:[ui('役割'),'work'],importance:[ui('重要度'),'star'],feature:[ui('機能'),'layers']};
function initialSelection(){
  const mode=timeline.mode||'map';
  const snap=before?snapshots.findIndex(s=>s.at===before.at):-1;
  const initial={mode,split:timeline.split,metric:timeline.metric||((before||mode==='compare'&&snapshots.length)?'models':defaultMetric()),...defaultRange()};
  if(snap>=0){initial.fromSnap=snap;initial.toSnap=snapshots.length;}
  for(const key of Object.keys(choices))initial[key]=Math.max(0,choices[key].indexOf(timeline[key]));
  return initial;
}
function validSelection(next){
  if(next.hi>=bins.length||next.lo>next.hi)Object.assign(next,defaultRange());
  for(const key of Object.keys(choices))if(next[key]>=choices[key].length)next[key]=0;
  return next;
}
const activeFilters=()=>Object.keys(choices).some(k=>state[k]&&!(k==='person'&&timeline.person))||state.lo>0||state.hi<bins.length-1;
const choice=k=>choices[k][state[k]||0];
const match=(expected,v)=>expected===undefined||expected===(v||null);
const roleMatch=p=>match(choice('person'),p.name)&&match(choice('role'),p.role);
function scopeAt(view,id,parent){
  const group=view==='area'?regions[id]:view==='feature'?features[id]:null;
  const node=view==='node'?nodes[id]:null;
  const ids=group?.models || (node?(node.ref?[id]:unique(links[id].filter(l=>nodes[l.id].ref&&!l.edge.stop).map(l=>l.id))):models);
  const ticket=node?.alias?id:null;
  const topic=node?.topic_id?id:null;
  const keys=new Set(ids.map(i=>identity(nodes[i].ref)));
  // A Wiki line can cite a question without establishing a model dependency.
  const cites=e=>node?.kind==='wiki'&&e.topicNode!=null&&links[id].some(l=>l.id===e.topicNode&&!l.edge.stop);
  const hits=e=>view==='all'||cites(e)||(view==='feature'?e.feature===group.name:
    topic!=null?topic===e.topicNode:ticket!=null?e.targets.includes(ticket):e.targets.some(i=>ids.includes(i)));
  // An open question can identify an exact model without giving it authority.
  const relevant=e=>hits(e)||(view!=='feature'&&topic==null&&ticket==null&&e.models.some(r=>
    ids.some(i=>!nodes[i].inactive&&identity(nodes[i].ref)===identity(r)&&r.observed_revision===nodes[i].ref.observed_revision)));
  return {view,id,ids,keys,topicHits:parent?e=>parent.topicHits(e)&&relevant(e):relevant,hits:parent?e=>parent.hits(e)&&hits(e):hits,label:group?.name||(node?caption(id):ui('プロジェクト全体'))};
}
const selectedScope=()=>scopeAt(state.view,state.id);
function recordsFor(scope,{range=true}={}){
  return events.filter(e=>(!range||inRange(e))&&scope.hits(e)&&match(choice('feature'),e.feature)&&match(choice('importance'),e.importance)
    &&peopleOf(e).some(roleMatch));
}
const ticketsOf=(rows,k)=>unique(rows.flatMap(e=>byKind(e.targets,k==='issues'?'issue':'pr')));
const countRecords=(rows,k)=>k==='events'?rows.length:ticketsOf(rows,k).length;
function members(s,scope,k){
  const inside=r=>scope.view==='all'||scope.keys.has(identity(r));
  return k==='models'?s.models.filter(inside):s.refs.filter(r=>inside(s.models[r.a]));
}
function measuredLength(s,items){
  return !items.length&&s.partial?null:items.length;
}
const structureCount=(s,scope,k)=>s?measuredLength(s,members(s,scope,k)):null;
const inPeriod=()=>snapshots.filter(inRange);
const recorded=rows=>bins.slice(state.lo,state.hi+1).some(b=>observed.has(byBin.get(b)))?rows.length:null;
function series(scope,k){
  const points=bins.map((b,i)=>({i,b,rows:[],value:null}));
  if(balanceMetric(k))topicSeries(points,scope,k);
  else if(structural(k)){
    for(const s of snapshots){
      const point=points[atBin(s)];
      if(point){point.snap=s;point.value=structureCount(s,scope,k);}
    }
  }else{
    for(const e of recordsFor(scope,{range:false}))points[atBin(e)]?.rows.push(e);
    for(const p of points)if(observed.has(p.i))p.value=countRecords(p.rows,k);
  }
  return points;
}
const number=v=>v==null?'—':String(v);
const unit=k=>k==='refs'?ui(' 本'):ui(' 件');
const counted=(k,n)=>k==='refs'?ui('{0}本',n):ui('{0}件',n);
const metricNote=k=>({
  events:ui('活動・論点の各版を1件ずつ集計。共同作業は1件です。'),
  topics:ui('区間の最終記録時点で未決の論点。調査・保留・再検討を含みます。機能と重要度はその時点の版で判定します。'),
  waiting:ui('区間の最終記録時点で、人の回答を待つ論点。前の区間からの持越しを含みます。'),
  issues:ui('記録から参照した GitHub Issue の数です。重複を除き、開閉の履歴は含みません。'),
  prs:ui('記録から参照したPRを重複を除いて集計。マージ日とは異なります。'),
  models:state.mode==='compare'?ui('選択した時点の構造。記録の絞り込みは適用しません。'):ui('各区間で最後に保存した構造。記録の絞り込みは適用しません。'),
  refs:ui('対象の構造からの参照本数。版不明も含みます。記録の絞り込みは適用しません。')
})[k];
function selectOne(parent,title,values,selected,choose,cls=''){
  const label=add(parent,'label',null,'selectBox '+cls);
  const s=add(label,'select');
  s.setAttribute('aria-label',title);
  for(const [val,text] of values){
    const o=add(s,'option',text);
    o.value=val;
    o.selected=String(val)===String(selected);
  }
  icon(label,'down');
  s.onchange=()=>choose(s.value);
  return s;
}
function filterBar(){
  const box=$('filters');
  const date=button(box,rangeName(true),dates,'periodButton','calendar');
  date.setAttribute('aria-label',ui('表示期間　{0} UTC',rangeName()));
  date.disabled=!bins.length;
  for(const [key,[name,symbol]] of Object.entries(axes)){
    const values=choices[key].map((v,i)=>[i,i?(v||ui('{0}未記録',name)):name]);
    const el=selectOne(box,name,values,state[key],v=>change({[key]:+v}),'axisFilter');
    el.parentNode.prepend(icon(el.parentNode,symbol));
    el.parentNode.classList.toggle('active',!!state[key]);
    add(el.parentNode,'span',values[state[key]][1],'selectedFilter').setAttribute('aria-hidden','true');
    el.disabled=values.length===1 || key==='person' && !!timeline.person;
    el.title=timeline.person&&key==='person'?ui('このレポートに含めた人'):(el.selectedOptions[0]?.text||name);
  }
  const clear=button(box,'',()=>change({...defaultRange(),person:timeline.person?state.person:0,role:0,importance:0,feature:0,fromSnap:null,toSnap:null}),'clear','return');
  clear.setAttribute('aria-label',ui('期間と記録の条件を解除'));
  clear.disabled=!activeFilters();
}
function setRange(lo,hi,replace=false){
  const delta={lo,hi,fromSnap:null,toSnap:null};
  if(replace)update(delta);
  else change(delta);
}
function dates(){
  const body=dialog(ui('期間を選択'));
  add(body,'p',ui('開発記録をUTCで集計します。構造マップには今回の入力を表示します。'));
  const values=bins.map((b,i)=>[i,periodName(b)]);
  const row=add(body,'div',null,'dateFields');
  const from=selectOne(row,ui('期間の開始'),values,state.lo,check);
  add(row,'span',ui('〜'));
  const to=selectOne(row,ui('期間の終了'),values,state.hi,check);
  const message=add(body,'small');
  message.setAttribute('role','alert');
  const bar=add(body,'div',null,'row');
  button(bar,ui('全期間'),()=>setRange(0,bins.length-1),'choice');
  const apply=button(bar,ui('期間を適用'),()=>setRange(+from.value,+to.value),'primary');
  function check(){
    apply.disabled=+from.value>+to.value;
    message.textContent=apply.disabled?ui('開始は終了より前か、同じ時点を選んでください。'):'';
  }
}

// Only an explicit action starts playback. One history entry represents the
// whole passage; manual input, hiding the tab or opening a source pauses it.
let timer=0,playingTick=false,channel;
function stopPlay(){
  clearTimeout(timer);
  timer=0;
  channel=null;
  document.querySelectorAll('[data-play]').forEach(b=>b.sync());
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPlay();});
function transport(parent,kind,index,size,move){
  const box=add(parent,'div',null,'transport');
  const flow=kind==='flow';
  const previous=button(box,'',()=>move(index-1),'arrow','prev');
  previous.setAttribute('aria-label',flow?ui('前の手順'):ui('前の期間'));
  previous.disabled=index<=0;
  const run=button(box,'',()=>{
    if(timer){stopPlay();return;}
    channel=kind;
    let i=index>=size-1?-1:index;
    const tick=()=>{
      const first=!timer;
      if(++i===size-1)stopPlay();
      else timer=setTimeout(tick,kind==='flow'?2200:1250);
      playingTick=true;
      try{move(i,!first);}finally{playingTick=false;}
    };
    tick();
  },'play');
  run.disabled=size<2;
  run.dataset.play=kind;
  run.dataset.key='play-'+kind;
  run.sync=()=>{
    const on=channel===kind;
    run.replaceChildren();
    icon(run,on?'pause':'play');
    const action=on?ui('停止'):ui('再生');
    run.append(action);
    run.setAttribute('aria-label',flow?ui('手順を{0}',action):ui('期間を{0}',action));
  };
  run.sync();
  const next=button(box,'',()=>move(index+1),'arrow','next');
  next.setAttribute('aria-label',flow?ui('次の手順'):ui('次の期間'));
  next.disabled=index>=size-1;
}
function drawAxis(rows){
  const panel=$('axis');
  if(rangeWarning)add(panel,'small',rangeWarning,'caution');
  const box=add(panel,'div',null,'axisTools');
  add(box,'strong',interval==='hour'?ui('時間別の記録'):interval==='day'?ui('日別の記録'):ui('月別の記録'));
  add(box,'small','UTC');
  const multi=state.hi!==state.lo;
  transport(box,'axis',multi?-1:state.lo,bins.length,(i,replace)=>setRange(i,i,replace));
  const track=add(panel,'div',null,'axisTrack');
  track.dataset.scroll='axisTrack';
  const points=series(selectedScope(),'events');
  const rail=add(track,'div',null,'axisRail');
  rail.style.minWidth=(points.length>16?(interval==='hour'?2.35:1.85):2.85)*points.length+'rem';
  const max=Math.max(1,...points.map(p=>p.value));
  const gap=points.length>16?Math.ceil(points.length/12):1;
  for(const {i,b,value:n} of points){
    const selected=i>=state.lo&&i<=state.hi;
    const btn=button(rail,null,e=>{
      if(e.shiftKey)setRange(Math.min(state.lo,i),Math.max(state.lo,i));
      else setRange(i,i);
    },'bucket');
    btn.dataset.bin=i;
    btn.setAttribute('aria-pressed',String(selected));
    btn.title=periodName(b)+'　'+(n==null?ui('未観測'):ui('{0}件',n));
    btn.setAttribute('aria-label',btn.title);
    const bar=add(btn,'span',null,'bar');
    bar.style.height=1.9*(n||0)/max+'rem';
    add(bar,'b',number(n));
    const midnight=interval==='hour'&&i&&b.endsWith('T00');
    if(midnight||!(i%gap))add(btn,'small',midnight?b.slice(5,10).replace('-','/'):interval==='hour'?ui('{0}時',b.slice(-2)):shortDate(b,i));
    if(i===state.lo||i===state.hi)btn.classList.add('boundary');
  }
  if(!bins.length)add(rail,'p',ui('この範囲の開発記録と構造の保存はありません。'));
  if(points.length>1)rangeHandles(rail);

  const total=add(panel,'div',null,'axisTotal');
  const link=button(total,null,()=>showRecords(rows),'total');
  add(link,'small',ui('記録の明細'));
  add(link,'strong',number(recorded(rows)));
  link.append(unit('events'));
  icon(link,'next');
  link.disabled=!rows.length;
  button(total,ui('全期間に戻す'),()=>setRange(0,bins.length-1),'link').disabled=!bins.length||state.lo===0&&state.hi===bins.length-1;
}
function align(track,cell,inset=0){
  if(!cell||!track||track.scrollWidth<=track.clientWidth)return;
  const offset=cell.getBoundingClientRect().left-track.getBoundingClientRect().left;
  track.scrollLeft+=offset-(track.clientWidth+inset-cell.offsetWidth)/2;
}
function revealPeriod(){
  if(state.lo===0&&state.hi===bins.length-1)return;
  const axis=$('axis').querySelector('.axisTrack');
  align(axis,axis.querySelector('[data-bin="'+state.lo+'"]'));
  if(state.mode!=='trend')return;
  align(map.querySelector('.scroll'),map.querySelector('[data-point="'+state.lo+'"]'));
  const table=map.querySelector('.matrix');
  const header=table?.querySelector('thead tr');
  align(table,header?.cells[state.lo+1],header?.cells[0].offsetWidth);
}
// A drag previews the range in the rail and commits once. The date chooser
// and keyboard expose the same bounds without requiring a pointer gesture.
function rangeHandles(rail){
  const buttons=[...rail.children];
  for(const start of [true,false]){
    const handle=add(rail,'div',null,'grip');
    const min=start?0:state.lo,max=start?state.hi:bins.length-1;
    const initial=start?state.lo:state.hi;
    const clamp=i=>Math.min(max,Math.max(min,i));
    const apply=i=>start?setRange(i,state.hi):setRange(state.lo,i);
    handle.tabIndex=0;
    handle.setAttribute('role','slider');
    handle.setAttribute('aria-label',start?ui('表示の開始'):ui('表示の終了'));
    handle.setAttribute('aria-valuemin',min);
    handle.setAttribute('aria-valuemax',max);
    function draw(i){
      handle.style.left=100*(start?i:i+1)/bins.length+'%';
      handle.setAttribute('aria-valuenow',i);
      handle.setAttribute('aria-valuetext',periodName(bins[i]));
    }
    draw(initial);
    handle.onkeydown=e=>{
      const d={ArrowRight:initial+1,ArrowLeft:initial-1,ArrowUp:initial+1,ArrowDown:initial-1,Home:min,End:max};
      if(!Object.hasOwn(d,e.key))return;
      e.preventDefault();
      apply(clamp(d[e.key]));
      $('axis').querySelectorAll('.grip')[start?0:1].focus();
    };
    handle.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      stopPlay();
      const width=rail.getBoundingClientRect().width/bins.length;
      let next=initial;
      handle.setPointerCapture(e.pointerId);
      function preview(i){
        draw(i);
        for(const [j,b] of buttons.entries())b.setAttribute('aria-pressed',String(start?j>=i&&j<=state.hi:j<=i&&j>=state.lo));
      }
      handle.onpointermove=move=>{
        next=clamp(initial+Math.round((move.clientX-e.clientX)/width));
        preview(next);
      };
      handle.onlostpointercapture=()=>{
        handle.onpointermove=null;
        preview(initial);
      };
      handle.onpointerup=()=>{if(next!==initial)apply(next);};
    };
  }
}
const kindsOfWork={design:ui('設計'),change:ui('変更'),implementation:ui('実装'),verification:ui('検証'),investigation:ui('調査'),review:ui('レビュー'),decision:ui('判断'),topic:ui('論点')};
const workLabel=r=>r.topic?.stage||kindsOfWork[r.kind]||r.kind;
const credited=e=>peopleOf(e).map(p=>p.name?[p.name,p.role].filter(Boolean).join(' · '):ui('開発者未記録')).join(ui('、'));
function refDetails(parent,r,linked=true){
  const id=models.find(i=>identity(nodes[i].ref)===identity(r));
  const exact=linked&&id!=null&&r.observed_revision!=null&&r.observed_revision===nodes[id].ref.observed_revision&&!nodes[id].inactive;
  if(exact)buttonTo(parent,id,identity(r));
  else{
    const row=add(parent,'div',null,'pastRef');
    add(row,'strong',identity(r));
    add(row,'small',version(r)+' · '+(id==null?ui('今回の入力になし'):!linked?ui('参考'):ui('現行版との対応を要確認')));
  }
}
function recordDetail(e){
  const body=dialog(ui('開発記録　·　{0} UTC',dateTime(e.at)),'',true);
  add(body,'small',[workLabel(e),e.importance?ui('重要度 {0}',e.importance):ui('重要度未記録')].join('　·　'));
  add(body,'h3',e.feature||ui('機能未記録'));
  add(body,'p',credited(e));
  if(e.summary)add(body,'p',e.summary);
  if(e.topicNode!=null)button(body,ui('論点の経緯　{0}',e.topic?.question||e.topic_id),()=>pick(e.topicNode,{step:events.indexOf(e)}),'entry','topic');
  if(e.stopped)add(body,'small',e.stopped,'caution');
  for(const id of e.targets.filter(i=>nodes[i].alias))buttonTo(body,id);
  for(const r of e.models)refDetails(body,r,!e.stopped);
  source(body,e);
}
function showRecords(rows,k='events',title=ui('選択範囲')){
  const tickets=k!=='events'?ticketsOf(rows,k):null;
  const body=dialog(ui('{0}　·　{1} {2}件',title,metrics[k],countRecords(rows,k)));
  add(body,'small',metricNote(k));
  const input=add(body,'input');
  input.type='search';
  input.placeholder=ui('機能・論点・開発者・役割・GitHub Issue で絞り込む');
  input.setAttribute('aria-label',ui('明細を絞り込む'));
  const result=add(body,'div',null,'recordList');
  function fill(){
    result.replaceChildren();
    const q=normalize(input.value);
    const matches=e=>normalize([e.feature,e.topic_id,e.topic?.question,e.kind,e.topic?.state,e.importance,
      ...peopleOf(e).flatMap(p=>[p.name,p.role]),e.at,...e.targets.map(caption)].join(' ')).includes(q);
    const items=rows.filter(matches).reverse();
    if(tickets)for(const id of tickets){
      const linked=items.filter(e=>e.targets.includes(id));
      if(!linked.length)continue;
      buttonTo(result,id,ui('{0}件の記録から参照',linked.length));
      for(const e of linked)entry(e);
    }
    else for(const e of items)entry(e);
    if(!result.children.length)add(result,'p',ui('一致する記録はありません。'));
  }
  function entry(e){
    const b=button(result,null,()=>recordDetail(e),'entry compact');
    add(b,'small',dateTime(e.at)+'　·　'+workLabel(e)+'　·　'+(e.importance||ui('重要度未記録')));
    add(b,'strong',e.feature||ui('機能未記録'));
    add(b,'small',[credited(e),...e.targets.filter(i=>nodes[i].alias).map(caption)].join('　'));
  }
  fill();
  input.oninput=fill;
  input.focus({preventScroll:true});
}
function showSnapshot(s,scope,k){
  const list=members(s,scope,k);
  const n=measuredLength(s,list);
  const body=dialog(snapshotLabel(s)+'　·　'+metrics[k]+' '+(n==null?ui('不明'):counted(k,n)));
  add(body,'small',scope.label+'　·　'+metricNote(k));
  if(s.partial)add(body,'small',ui('入力に未確認の箇所があります。'),'caution');
  if(s!==current)source(body,s);
  for(const x of list){
    if(k==='models')refDetails(body,x);
    else{
      const pair=add(body,'div',null,'pair');
      refDetails(pair,s.models[x.a]);
      const relation={upstream:ui('上流'),constraint:ui('制約'),supersedes:ui('置換元'),related:ui('関連'),context:ui('背景')}[x.via];
      add(pair,'small',relation+' → '+({current:ui('同じ版'),stale:ui('版違い'),unknown:ui('版不明')})[x.status]);
      refDetails(pair,s.models[x.b]);
    }
  }
}
function openPoint(p,scope,k){
  if(balanceMetric(k))topicPoint(p,k);
  else if(p.snap)showSnapshot(p.snap,scope,k);
  else showRecords(p.rows,k,periodName(p.b));
}


function counts(scope,rows,k){
  if(balanceMetric(k))return series(scope,k).slice(state.lo,state.hi+1).findLast(p=>p.value!=null)?.value??null;
  if(structural(k)){
    const s=inPeriod().at(-1);
    return structureCount(s,scope,k);
  }
  return recorded(rows)==null?null:countRecords(rows,k);
}
function measures(scope,rows,ends){
  const box=add(map,'div',null,'measures');
  for(const [k,name] of Object.entries(metrics)){
    const b=button(box,null,()=>change({metric:k}),'measure');
    b.dataset.metric=k;
    b.setAttribute('aria-pressed',String(k===state.metric));
    add(b,'span',name);
    b.title=metricNote(k);
    if(ends && structural(k)!==structural(state.metric)){
      add(b,'small',structural(k)?ui('保存時点を比較 ›'):ui('期間を比較 ›'));
      continue;
    }
    const v=ends?ends(k).map(p=>number(p.value)).join(' → '):number(counts(scope,rows,k));
    add(b,'strong',v);
    add(b,'small',ends?(structural(k)?ui('時点 A → B'):ui('期間 A → B')):structural(k)?ui('期間内の最終保存'):balanceMetric(k)?ui('最終記録時の残数'):ui('期間内の合計'));
  }
  redraw=()=>align(box,box.querySelector('[aria-pressed=true]'));
}
function scaleLine(parent,seq,max){
  const chart=svg(parent,'svg',{viewBox:'0 0 '+seq.length*100+' 100',class:'curve','aria-hidden':'true',preserveAspectRatio:'none'});
  let line=[];
  function segment(){
    if(line.length>1){
      const points=line.map(p=>p.join(',')).join(' ');
      svg(chart,'polygon',{points:line[0][0]+',100 '+points+' '+line.at(-1)[0]+',100'});
      svg(chart,'polyline',{points,'vector-effect':'non-scaling-stroke'});
    }
    line=[];
  }
  seq.forEach(({value},i)=>{
    if(value==null)segment();
    else line.push([100*i+50,100-100*value/max]);
  });
  segment();
}
function plot(seq,scope,k){
  const parent=add(map,'div',null,'graphArea');
  const peak=Math.max(...seq.map(p=>p.value),1);
  const step=Math.ceil(peak/4),max=step*4;
  const ticks=add(parent,'div',null,'ticks');
  for(let i=4;i>=0;i--)add(ticks,'small',i*step);
  const frame=add(parent,'div',null,'scroll');
  frame.dataset.scroll='chart';
  const graph=add(frame,'div',null,'graph');
  graph.style.minWidth=seq.length*2.35+'rem';
  scaleLine(graph,seq,max);
  for(const p of seq){
    const {i,b,value:v}=p;
    const cell=button(graph,null,()=>openPoint(p,scope,k),'point');
    cell.dataset.point=i;
    cell.disabled=v==null;
    cell.title=periodName(b)+'　'+(v==null?ui('未観測'):counted(k,v))+(p.snap?'　'+snapshotLabel(p.snap):'');
    cell.setAttribute('aria-label',cell.title);
    if(i<state.lo||i>state.hi)cell.classList.add('dim');
    else if(state.lo===state.hi)cell.classList.add('chosen');
    const dot=add(cell,'span');
    dot.style.bottom=100*(v||0)/max+'%';
    add(dot,'b',number(v));
    add(cell,'small',interval==='hour'?(b.endsWith('T00')?b.slice(5,10).replace('-','/'):ui('{0}時',b.slice(-2))):shortDate(b,i));
  }
}
function heatmap(parent,corner,columns,groups){
  const wrap=add(parent,'div',null,'matrix');
  wrap.dataset.scroll='matrix';
  const table=add(wrap,'table');
  table.setAttribute('aria-label',ui('{0}別の内訳',corner));
  const head=add(table,'thead'), header=add(head,'tr');
  add(header,'th',corner);
  for(const h of columns){
    const th=add(header,'th');
    if(h.choose)button(th,h.name,h.choose);
    else th.textContent=h.name;
    if(h.title)th.title=h.title;
    if(h.chosen)th.className='chosen';
  }
  const body=add(table,'tbody');
  const max=groups.reduce((n,g)=>g.cells.reduce((a,c)=>Math.max(a,c.value||0),n),1);
  const grid=[];
  let cross=[];
  function light(...items){
    cross.forEach(el=>el.classList.remove('lit'));
    cross=items;
    cross.forEach(el=>el.classList.add('lit'));
  }
  for(const [y,g] of groups.entries()){
    const tr=add(body,'tr');
    const row=add(tr,'th');
    row.scope='row';
    if(g.choose)button(row,g.name,g.choose);
    else row.textContent=g.name;
    grid[y]=g.cells.map(({value,open},x)=>{
      const td=add(tr,'td',null,columns[x].chosen?'chosen':'');
      const label=g.name+'　'+(columns[x].title||columns[x].name)+'　'+(value==null?ui('未観測'):ui('{0}件',value));
      if(value==null){add(td,'span','—').title=label;return null;}
      const b=button(td,String(value),open,'heat h'+Math.ceil(5*value/max));
      b.title=label;
      b.setAttribute('aria-label',label);
      b.onfocus=b.onpointerenter=()=>light(row,header.cells[x+1],tr,b);
      b.onblur=b.onpointerleave=()=>light();
      b.onkeydown=e=>{
        const d={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
        if(!d)return;
        e.preventDefault();
        let i=x+d[0],j=y+d[1];
        while(grid[j]&&i>=0&&i<columns.length&&!grid[j][i]){i+=d[0];j+=d[1];}
        grid[j]?.[i]?.focus();
      };
      return b;
    });
  }
}
function breakdown(scope){
  if(scope.view==='all')return regions.map((r,i)=>({...scopeAt('area',i),select:()=>region(i)}));
  // A ticket can narrow a model to just some of its records. When opening a
  // model would widen the scope, leave drill-down on the scoped values.
  const drill=childFeature()!=null && !(scope.view==='node' && nodes[scope.id].alias);
  return scope.ids.map(i=>({...scopeAt('node',i,scope),
    select:drill && !(scope.view==='node' && scope.id===i)?()=>enter('node',i,[i]):null}));
}
function histogram(parent,title,items){
  if(!items.length)return;
  add(parent,'h3',title);
  const bars=add(parent,'div',null,'bars');
  const max=Math.max(...items.map(x=>x.n),1);
  for(const {name,n,open} of items){
    const b=button(bars,null,open,'barRow');
    add(b,'span',name);
    add(b,'strong',number(n));
    const track=add(b,'div');
    add(track,'i').style.width=100*n/max+'%';
  }
}
function histRows(parent,rows,split){
  const list=groupRows(rows,split).map(({name,items})=>({name,n:items.length,open:()=>showRecords(items,'events',name)}));
  histogram(parent,ui('{0}別の記録',groupsBy[split]),list);
}
function metricLegend(parent){
  add(parent,'small',ui('{0}　— は未観測または不明です。',metricNote(state.metric)));
}
function trendView(scope,rows){
  const k=state.metric, seq=series(scope,k);
  const available=seq.slice(state.lo,state.hi+1).filter(p=>p.value!=null);
  const peak=available.reduce((a,p)=>!a||a.value<=p.value?p:a,null);
  heading(ui('時系列'),scope.label,ui('{0}の推移',metrics[k]),ui('選択した期間'));
  measures(scope,rows);
  if(seq.length)plot(seq,scope,k);
  if(!peak)add(map,'p',ui('選択した期間に、この指標を確かめられる記録がありません。'),'blank');
  const byModel=scope.view==='all'?ui('領域'):ui('モデル');
  const split=structural(k)||balanceMetric(k)||!state.split||state.split==='time'?'area':state.split;
  const label=split==='area'?byModel:groupsBy[split];
  if(!structural(k)&&!balanceMetric(k)){
    const options=['area','feature','role','importance'].map(v=>[v,ui('{0}別',v==='area'?byModel:groupsBy[v])]);
    selectOne(tools,ui('推移の内訳'),options,split,v=>change({split:v}));
  }
  const groups=split==='area'?breakdown(scope):groupRows(recordsFor(scope,{range:false}),split).map(g=>{
    const items=new Set(g.items);
    return {...scope,label:g.name,hits:e=>items.has(e),
      select:()=>showRecords(g.items.filter(inRange),'events',g.name)};
  });
  if(groups.length&&bins.length){
    const bar=add(map,'div',null,'subheading');
    add(bar,'h3',ui('{0}別の{1}',label,metrics[k]));
    heatLegend(bar);
    const columns=bins.map((b,i)=>({name:shortDate(b,i),title:periodName(b),chosen:(state.lo>0||state.hi<bins.length-1)&&i>=state.lo&&i<=state.hi,choose:()=>setRange(i,i)}));
    heatmap(map,label,columns,groups.map(g=>({
      name:g.label,choose:g.select,cells:series(g,k).map(p=>({value:p.value,open:()=>openPoint(p,g,k)}))
    })));
  }
  const tag=add(side,'div',null,'readout');
  add(tag,'small',rangeName()+'　UTC');
  add(tag,'strong',number(counts(scope,rows,k)));
  tag.append(unit(k));
  if(structural(k)){
    const points=inPeriod();
    const last=points.at(-1);
    if(last)button(tag,ui('最終保存の内訳'),()=>showSnapshot(last,scope,k),'link','next');
    if(points.length)button(side,ui('保存時点を選んで比較　{0}',points.length),()=>switchMode('compare'),'choice','compare');
    if(points.some(s=>s.partial))add(side,'small',ui('入力に未確認の箇所を含みます。'),'caution');
  }else if(balanceMetric(k)){
    if(restrictedTopics())unavailableTopics(side);
    else{
      const start=latestTopics(scope,state.lo-1);
      if(start)add(side,'small',ui('開始前の持越し　{0}件',start.filter(e=>k==='waiting'?waitingForDecision(e.topic):openTopic(e.topic)).length));
      const p=available.at(-1);
      if(p)button(tag,ui('最終記録の内訳'),()=>openPoint(p,scope,k),'link','next');
      button(side,ui('論点の経緯へ'),()=>change({mode:'map',emphasis:'topics',page:0}),'choice','topic');
    }
  }else if(rows.length)button(tag,ui('参照した記録'),()=>showRecords(rows,k),'link','next');
  metricLegend(side);
  if(peak)button(side,ui('最大　{0}　{1}',periodName(peak.b),counted(k,peak.value)),()=>openPoint(peak,scope,k),'entry compact','trend');
  if(balanceMetric(k)){
    add($('ribbon'),'small',ui('各点から当時の論点へ進めます。領域・モデル別の内訳は、今の版と対応するものに限ります。'));
    return;
  }
  if(!structural(k))histRows(side,rows,'feature');
  else histogram(side,ui('最終保存の内訳'),groups.flatMap(g=>{
    const s=inPeriod().at(-1),n=structureCount(s,g,k);
    return n?[{name:g.label,n,open:()=>showSnapshot(s,g,k)}]:[];
  }));
  add($('ribbon'),'small',ui('点やセルで内訳を開きます。複数の対象にまたがる記録は、全体では1件です。'));
}
function heatLegend(parent){
  const row=add(parent,'span',ui('少'),'heatLegend');
  for(let i=0;i<=5;i++)add(row,'i',null,'h'+i);
  row.append(ui('多'));
}


// The same event may have many participants and roles. Each matrix cell and
// each total counts the source event once, never a sum of its other cells.
function groupRows(rows,by,who){
  const groups=new Map();
  for(const e of rows){
    const people=peopleOf(e).filter(p=>roleMatch(p)&&match(who,p.name));
    if(!people.length)continue;
    const values=by==='area'?e.targets.filter(i=>nodes[i].ref).map(i=>regions[area(i)].name):
      by==='time'?[stamp(e.at)]:by==='person'||by==='role'?people.map(p=>by==='role'?p.role:p.name):[e[by]];
    for(const v of new Set(values.length?values:[null])){
      if(!groups.has(v))groups.set(v,[]);
      groups.get(v).push(e);
    }
  }
  return [...groups].map(([key,items])=>({key,items,name:by==='time'?periodName(key):key||ui('未記録')}));
}
function peopleView(scope,rows){
  const split=state.split||'feature';
  heading(ui('開発者の関与'),scope.label,ui('{0}別の開発記録',groupsBy[split]),ui('記録の範囲'));
  if(recorded(rows)==null){
    add(map,'p',ui('この期間の開発記録は未観測です。'),'blank');
    add(side,'p',ui('開発者の人数や関与の割合は計算できません。'));
    return;
  }
  const people=groupRows(rows,'person');
  const known=people.filter(g=>g.key).length;
  selectOne(tools,ui('開発者ごとの内訳'),Object.entries(groupsBy).map(([v,n])=>[v,ui('{0}別',n)]),split,v=>change({split:v}));
  const title=add(map,'div',null,'subheading');
  add(title,'h3',ui('開発者 {0}名　·　{1}件',known,rows.length));
  heatLegend(title);
  if(people.length){
    const groups=groupRows(rows,split);
    const columns=groups.map(g=>({name:g.name,choose:()=>showRecords(g.items,'events',g.name)}));
    const content=people.map(p=>{
      const shared=groupRows(p.items,split,p.key);
      const cells=groups.map(g=>{
        const items=shared.find(c=>c.key===g.key)?.items||[];
        return {value:items.length,open:()=>showRecords(items,'events',p.name+'　·　'+g.name)};
      });
      return {name:p.name+'　'+p.items.length,choose:()=>showRecords(p.items,'events',p.name),cells};
    });
    heatmap(map,ui('開発者　計'),columns,content);
    const pairs=add(map,'div',null,'pairedHist');
    histRows(add(pairs,'div'),rows,split==='role'?'importance':'role');
    histRows(add(pairs,'div'),rows,split==='time'?'area':'time');
  }else add(map,'p',ui('この条件に一致する開発記録はありません。'),'blank');
  if(!rows.length){
    add(side,'p',ui('期間内に開発記録がありますが、現在の条件に一致する記録はありません。'));
    return;
  }
  const assigned=rows.filter(e=>e.people.length);
  const info=add(side,'div',null,'coverage');
  const dial=svg(info,'svg',{viewBox:'0 0 44 44','aria-hidden':'true'});
  svg(dial,'circle',{cx:22,cy:22,r:17});
  svg(dial,'circle',{cx:22,cy:22,r:17,pathLength:100,'stroke-dasharray':100*assigned.length/(rows.length||1)+' 100'});
  const description=add(info,'div');
  add(description,'small',ui('開発者の記録あり'));
  add(description,'strong',ui('{0} / {1}件',assigned.length,rows.length));
  for(const [name,missing] of [[ui('開発者'),rows.filter(e=>!e.people.length)],[ui('重要度'),rows.filter(e=>!e.importance)],[ui('役割'),rows.filter(e=>!e.people.some(p=>p.role))]]){
    if(missing.length)button(side,ui('{0}未記録　{1}件',name,missing.length),()=>showRecords(missing,'events',ui('{0}未記録',name)),'entry compact','info');
  }
  add(side,'p',[timeline.named?ui('記録の表記を使用。'):ui('参加者名はこのファイル内だけの別名です。'),
    timeline.person?ui('指定された人だけを収録しています。'):'',ui('記録件数は工数や成果の大きさを表しません。')].filter(Boolean).join(' '));
  add($('ribbon'),'small',ui('共同作業は各人・各役割に表示し、全体では1件です。セルを選ぶと根拠を確認できます。'));
}
function compareView(scope,rows){
  const k=state.metric;
  const saved=inPeriod(), choices=[...saved,current];
  const pickSnap=(n,fallback)=>n===snapshots.length?current:saved.includes(snapshots[n])?snapshots[n]:fallback;
  const left=pickSnap(state.fromSnap,saved[0]);
  const bounded=timeline.from||timeline.to||state.lo!==0||state.hi!==bins.length-1;
  const right=pickSnap(state.toSnap,bounded?saved.at(-1):current);
  const chosen=[left,right];
  const endpoint=(g,key,i)=>{
    if(structural(key)){
      const snap=chosen[i];
      return {snap,value:structureCount(snap,g,key)};
    }
    return series(g,key)[i?state.hi:state.lo]||{value:null};
  };
  const ends=(key,g=scope)=>[endpoint(g,key,0),endpoint(g,key,1)];
  const [a,b]=ends(k);
  const hasBoth=a.value!=null&&b.value!=null;
  const delta=(x,y)=>x==null||y==null?'—':(y>x?'+':'')+(y-x);
  heading(ui('比較・分析'),scope.label,ui('{0}の比較',metrics[k]),ui('A から B への変化'));
  measures(scope,rows,ends);
  const fields=add(map,'div',null,'dateFields');
  for(const i of [0,1]){
    const controls=add(fields,'div',null,'endpointField');
    add(controls,'strong',i?'B':'A');
    if(structural(k)){
      const index=s=>s===current?snapshots.length:snapshots.indexOf(s);
      const values=choices.map(s=>[index(s),snapshotLabel(s)]);
      if(!chosen[i])values.unshift([-1,ui('保存なし')]);
      const select=selectOne(controls,i?ui('比較する構造'):ui('基準の構造'),values,index(chosen[i]),v=>change({[i?'toSnap':'fromSnap']:+v}));
      select.disabled=!saved.length;
    }else{
      const values=bins.map((b,i)=>[i,periodName(b)]);
      const select=selectOne(controls,i?ui('比較する期間'):ui('基準の期間'),values,i?state.hi:state.lo,v=>i?setRange(state.lo,+v):setRange(+v,state.hi));
      for(const o of select.options)o.disabled=i?+o.value<state.lo:+o.value>state.hi;
      select.disabled=!bins.length;
    }
  }
  const same=structural(k)?left===right:state.lo===state.hi;
  if(same||!hasBoth)add(map,'small',!hasBoth?ui('値が不明なため、差は計算できません。'):ui('A と B は同じ時点です。'),'caution');
  const items=[scope,...breakdown(scope).filter(g=>scope.view!=='node'||g.id!==scope.id)];
  const bars=add(map,'div',null,'compareBars');
  const max=Math.max(1,a.value,b.value);
  for(const g of items){
    const [p,q]=ends(k,g);
    const line=add(bars,'div',null,'dual');
    if(g.select)button(line,g.label,g.select,'groupName');
    else add(line,'strong',g.label);
    const pair=add(line,'div');
    for(const [i,point] of [p,q].entries()){
      const v=point.value;
      const row=button(pair,null,()=>openPoint(point,g,k),'length');
      row.disabled=v==null;
      row.setAttribute('aria-label',g.label+' '+(i?'B':'A')+' '+counted(k,number(v)));
      row.append(i?'B':'A');
      const track=add(row,'span');
      add(track,'i').style.width=100*(v||0)/max+'%';
      add(row,'b',number(v));
    }
    add(line,'strong',delta(p.value,q.value));
  }
  const changeBox=add(side,'div',null,'readout');
  add(changeBox,'small',metrics[k]);
  add(changeBox,'strong',delta(a.value,b.value));
  changeBox.append(unit(k));
  add(changeBox,'small',number(a.value)+' → '+number(b.value));
  if(structural(k)){
    add(side,'small',ui('期間内の保存時点と、今回読み込んだ構造から選べます。開発者などの条件は活動にだけ適用します。'));
    if(chosen.some(s=>s?.partial))add(side,'small',ui('入力に未確認の箇所を含みます。片方にないだけで追加や削除を確定できません。'),'caution');
    if(hasBoth)versions(left,right,scope);
    for(const [i,s] of chosen.entries())if(s){
      button(side,(i?'B　':'A　')+snapshotLabel(s),()=>showSnapshot(s,scope,k),'entry compact','model');
    }
  }else{
    metricLegend(side);
    if(balanceMetric(k)&&restrictedTopics())unavailableTopics(side);
    for(const p of [a,b])if(p.value!=null)button(side,periodName(p.b)+' · '+counted(k,p.value),()=>openPoint(p,scope,k),'entry compact','trend');
  }
  add($('ribbon'),'small',ui('A と B の棒を選ぶと、その時点の内訳を確認できます。差は B − A です。'));
}
function versions(a,b,scope){
  const keyed=s=>new Map(members(s,scope,'models').map(r=>[identity(r),r]));
  const from=keyed(a),to=keyed(b);
  const onlyA=[],onlyB=[],changed=[],unknown=[],same=[];
  for(const key of new Set([...from.keys(),...to.keys()])){
    const l=from.get(key),r=to.get(key);
    const group=!l?onlyB:!r?onlyA:l.observed_revision==null||r.observed_revision==null?unknown:
      l.observed_revision!==r.observed_revision?changed:same;
    group.push([l,r]);
  }
  add(side,'h3',ui('モデルの識別子と版'));
  const grid=add(side,'div',null,'versionGrid');
  for(const [name,pairs] of [[ui('A のみ'),onlyA],[ui('B のみ'),onlyB],[ui('版変更'),changed],[ui('版不明'),unknown],[ui('同じ版'),same]]){
    const b=button(grid,null,()=>{
      const body=dialog(ui('{0}　·　{1}件',name,pairs.length));
      for(const [a,b] of pairs){
        const pair=add(body,'div',null,'pair');
        if(a)refDetails(pair,a);else add(pair,'small',ui('A になし'));
        add(pair,'small','→');
        if(b)refDetails(pair,b);else add(pair,'small',ui('B になし'));
      }
    },'entry');
    b.disabled=!pairs.length;
    add(b,'small',name);
    add(b,'strong',pairs.length);
  }
}
start();
