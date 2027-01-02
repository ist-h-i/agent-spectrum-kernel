const $ = id => document.getElementById(id);
const data = JSON.parse($('data').textContent);
const {project,asOf,repo,commit,edges,gaps,regions,features,scenarios,alerts,timeline,before} = data;
const nodes=data.nodes.slice();
const kinds = {model:'モデル',topic:'論点',wiki:'Wiki',issue:'GitHub Issue',pr:'PR',impl:'実装・定義',test:'テスト'};
const categories = {conflict:'資料の差',failed:'テスト失敗',version:'版違い',unknown:'版不明',history:'現行の適用外'};
const all = nodes.map((_,i)=>i), models = all.filter(i=>nodes[i].ref);
const links = nodes.map(()=>[]);
// Keep the current structure. A link sourced from another revision cannot
// describe the question at the selected date, even if the topic ID matches.
const topics=all.filter(i=>nodes[i].topic_id);
function selectRevisions(end){
  const latest=topicRevisions(end);
  const excluded=new Set([...timeline.opening,...events].filter(e=>e.topic&&latest.get(e.topic_id)!==e).map(e=>e.path));
  for(const id of topics){
    const n=data.nodes[id],e=latest.get(n.topic_id);
    nodes[id]={...n,title:e?.topic.question||n.topic_id,path:e?.path,state:e?.topic.stage,
      gaps:n.path===e?.path?n.gaps:[]};
  }
  for(const list of links)list.length=0;
  for(const edge of edges){
    const {a,b,record}=edge;
    if(record ? excluded.has(record) : excluded.has(data.nodes[a].path)||excluded.has(data.nodes[b].path))continue;
    links[a].push({id:b,edge});
    links[b].push({id:a,edge});
  }
}
const refs = edges.filter(e=>e.via && !e.stop);
const order = Object.keys(categories);
alerts.sort((a,b)=>order.indexOf(a.category)-order.indexOf(b.category));
const unique = items=>[...new Set(items)];
const identity = r=>[r.namespace,r.kind,r.artifact_id,r.item_id].filter(Boolean).join(' / ');
const version = r=>r.observed_revision==null?'版不明':'第'+r.observed_revision+'版';
const normalize = s=>s.normalize('NFKC').trim().toLowerCase();
const area = id=>regions.findIndex(r=>r.models.includes(id));
const includes = (a,id)=>a.targets.includes(id) || a.evidence.some(s=>s.id===id);
const warnings = ids=>alerts.filter(a=>ids.some(i=>includes(a,i)));
const actionable = a=>a.category!=='unknown' && a.category!=='history';
const versionAlert = a=>['version','unknown','history'].includes(a.category);
const alertLabel = a=>a.comparison==='unknown'?'要再確認':a.comparison==='different'?'値の差':categories[a.category];
function alertTitle(a) {
  const prefix=alertLabel(a)+' · ';
  return a.title.startsWith(prefix)?a.title.slice(prefix.length):a.title;
}
const visibleNode=i=>!nodes[i].topic_id||!!nodes[i].path;
const byKind = (list,k)=>list.filter(i=>nodes[i].kind===k&&visibleNode(i));
const relatedTo = ids=>unique(ids.flatMap(id=>links[id].map(l=>l.id)));
const checked = i=>links[i].some(l=>l.edge.check && !l.edge.stop);
const noResult = i=>links[i].some(({edge:e})=>e.check && !e.stop && !['passed','failed'].includes(e.check));
const scenariosFor = id=>scenarios.filter(s=>s.id===id);
function caption(id) {
  const n = nodes[id];
  if (n.alias) return n.alias+' · '+n.title.split(' ')[0].split('/').pop();
  if (n.kind!=='impl' || n.title!==n.path.split('/').pop()) return n.title;
  const peers = nodes.filter(x=>x!==n && x.kind==='impl' && x.title===n.title);
  const parts = n.path.split('/');
  let name = parts.pop();
  while (parts.length && peers.some(x=>x.path===name || x.path.endsWith('/'+name))) name = parts.pop()+'/'+name;
  return name;
}

function add(parent,tag,text,cls) {
  const el = document.createElement(tag);
  if (text!=null) el.textContent=text;
  if (cls) el.className=cls;
  parent.append(el);
  return el;
}
function svg(parent,tag,attrs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
  parent.append(el);
  return el;
}
function icon(parent,name) {
  const el = svg(parent,'svg',{class:'icon','aria-hidden':'true',viewBox:'0 0 24 24'});
  svg(el,'use',{href:'#'+name});
  return el;
}
function button(parent,label,fn,cls,symbol) {
  const b=add(parent,'button',null,cls);
  if (symbol) icon(b,symbol);
  if (label) add(b,'span',label);
  b.onclick=fn;
  return b;
}
function flag(parent,a,label=alertLabel(a)) {
  const badge=add(parent,'small',null,'flag');
  if (actionable(a)) {
    badge.classList.add('warning');
    icon(badge,'warn');
  }
  badge.append(label);
}
function mark(tile,ids) {
  let list=warnings(ids);
  if (state.emphasis==='versions') list=list.filter(versionAlert);
  if (state.emphasis==='checks' && nodes[ids[0]]?.ref) list=list.filter(a=>a.category==='failed');
  if (!list.length) return false;
  const major=list.filter(actionable);
  if (major.length) {
    tile.classList.add('marked');
    list=major;
  }
  const labels=unique(list.map(alertLabel));
  const label=labels.length===1?labels[0]:major.length?'警告':'参考';
  flag(tile,list[0],label+' '+list.length+'件');
  return list;
}
function buttonTo(parent,id,sub,cls='entry') {
  const n=nodes[id], b=button(parent,null,()=>pick(id),cls);
  b.dataset.node=id;
  const cap=add(b,'small',null,'cap');
  icon(cap,n.kind);
  cap.append([n.label,n.version,n.kind==='wiki'?'L'+n.line:''].filter(Boolean).join(' · '));
  add(b,'strong',caption(id));
  if (sub) add(b,'small',sub);
  if (scenariosFor(id).length && !state.hide && cls==='tile') add(b,'small','条件と処理 ›','flowHint');
  b.title=[n.title,n.ref?identity(n.ref):n.path,n.selector].filter(Boolean).join('\n');
  return b;
}
function source(parent,{path,line,endLine,url,source},title) {
  if (!url && !path) return;
  const anchor=line?(path?.endsWith('.md')?'?plain=1':'')+'#L'+line+(endLine?'-L'+endLine:''):'';
  const href=url || (repo && !path.split('/').includes('..') &&
    'https://github.com/'+repo+'/blob/'+commit+'/'+path.split('/').map(encodeURIComponent).join('/')+anchor);
  const place=path+(line?':'+line+(endLine?'–'+endLine:''):'');
  const value=title && !url && !repo ? title+'　'+place : title || source || url || place;
  const a=add(parent,href?'a':'small',value+(href?' ↗':''),'source');
  if (href) { a.href=href; a.target='_blank'; a.rel='noopener noreferrer'; }
}
function heading(title,sub,chart,context) {
  $('title').textContent=title;
  $('summary').textContent=sub;
  $('chartTitle').textContent=chart;
  $('contextTitle').textContent=context;
}
function toggle(parent,label,active,fn) {
  const b=button(parent,label,fn,'choice');
  b.setAttribute('aria-pressed',String(!!active));
  return b;
}
function pager(parent,index,count,change) {
  if (count<2) return;
  function arrow(step,label,symbol) {
    const b=button(parent,'',()=>{
      const y=b.getBoundingClientRect().top;
      change(index+step);
      const bar=parent.id?$(parent.id):map.querySelector('.via .tools');
      const target=bar.querySelector('[aria-label="'+label+'"]:enabled') || bar.querySelector('.arrow:enabled');
      if (target) {
        target.focus({preventScroll:true});
        scrollBy(0,target.getBoundingClientRect().top-y);
      }
    },'arrow',symbol);
    b.disabled=index+step<0 || index+step>=count;
    b.setAttribute('aria-label',label);
  }
  arrow(-1,'前へ','prev');
  add(parent,'small',(index+1)+' / '+count);
  arrow(1,'次へ','next');
}
function pages(list,size=6) {
  const page=Math.min(state.page||0,Math.max(0,Math.ceil(list.length/size)-1));
  pager($('controls'),page,Math.ceil(list.length/size),i=>update({page:i,pin:null}));
  return list.slice(page*size,(page+1)*size);
}
// A detail can replace a result list without losing the search or its scroll position.
let lastDialog;
const modal=$('dialog');
function dialog(title,cls='',nested=false) {
  stopPlay();
  const body=$('body');
  lastDialog=nested && modal.open?{title:$('dialogTitle').textContent,cls:modal.className,
    items:[...body.childNodes],top:body.scrollTop,focused:document.activeElement}:null;
  $('dialogTitle').textContent=title;
  modal.className=cls;
  body.replaceChildren();
  if (!modal.open) modal.showModal();
  body.scrollTop=0;
  if (lastDialog) button(body,'一覧に戻る',restoreList,'link restore','prev').focus({preventScroll:true});
  return body;
}
function restoreList(){
  const x=lastDialog;
  dialog(x.title,x.cls).replaceChildren(...x.items);
  $('body').scrollTop=x.top;
  x.focused?.focus({preventScroll:true});
}
modal.addEventListener('cancel',e=>{if(lastDialog){e.preventDefault();restoreList();}});
modal.onclick=e=>{
  if(e.target!==modal)return;
  const box=modal.getBoundingClientRect();
  if(e.clientX<box.left||e.clientY<box.top||e.clientX>box.right||e.clientY>box.bottom)modal.close();
};

// The mode is independent of the place in the graph. A change of place keeps
// the period and selectors, never an edge, scenario or page from another node.
const recent=[], map=$('map'), side=$('inspector'), tools=$('controls');
const modes={map:['構造マップ','flow'],trend:['時系列','trend'],people:['開発者','people'],compare:['比較・分析','compare']};
const saved=new Map();
let state={}, currentNotice, redraw=()=>{};
const reset=()=>go({view:'all',mode:'map',related:false,hide:false,emphasis:'',...defaultRange(),metric:defaultMetric(),person:timeline.person?1:0,role:0,importance:0,feature:0,split:null,fromSnap:null,toSnap:null});
const placeKey=()=>[state.mode,state.view,state.id,state.page,state.flow,state.pin,state.filter,state.lo,state.hi].join('/');
const preserve=['related','hide','emphasis','mode','lo','hi','person','role','importance','feature','metric','split','fromSnap','toSnap'];
const settings=()=>Object.fromEntries(preserve.map(k=>[k,state[k]]));
function encoded(){
  const hash=new URLSearchParams();
  for(const [key,v] of Object.entries(state))if(v||v===0)hash.set(key,v);
  return '#'+hash;
}
const focusable='button,select,input,[tabindex="0"]';
function focusKey(el){
  if(!el?.matches(focusable))return;
  return el.id || el.dataset.key || el.getAttribute('aria-label') ||
    (el.dataset.node!=null?'node:'+el.dataset.node:el.textContent);
}
function snapshot(){
  return {top:scrollY,key:focusKey(document.activeElement),scroll:[map,side,$('axis'),...document.querySelectorAll('[data-scroll]')]
    .map(el=>[el.id||el.dataset.scroll,el.scrollLeft,el.scrollTop])};
}
function recall(pos,focus){
  for(const [id,x,y] of pos?.scroll||[]){
    const el=$(id)||[...document.querySelectorAll('[data-scroll]')].find(e=>e.dataset.scroll===id);
    if(el){el.scrollLeft=x;el.scrollTop=y;}
  }
  scrollTo(0,pos?.top||0);
  const dest=focus && [...document.querySelectorAll(focusable)].find(e=>!e.disabled && !e.closest('dialog') && focusKey(e)===focus);
  (dest||$('title')).focus({preventScroll:true});
}
function go(next,remember=true,restore){
  if(!playingTick)stopPlay();
  if(modal.open)modal.close();
  const old=state, here=placeKey(), pos=snapshot(), oldURL=encoded();
  const depth=history.state?.depth||0;
  if(state.view && !restore){
    saved.set(here,pos);
    history.replaceState({depth,pos},'',oldURL);
  }
  state=restore?next:{...settings(),...next};
  if(old.hi!==state.hi)selectRevisions(state.hi);
  const same=state.view===old.view && state.id===old.id;
  const url=encoded();
  if(!restore) {
    const push=remember && old.view && oldURL!==url;
    history[push?'pushState':'replaceState']({depth:depth+Number(!!push)},'',url);
  }
  if(state.view==='node'){
    const idx=recent.indexOf(state.id);
    if(idx>=0)recent.splice(idx,1);
    recent.unshift(state.id);
  }
  const previous=restore || (same && old.mode!==state.mode?saved.get(placeKey()):same?pos:null);
  render();
  recall(previous,restore?.key || (same?pos.key:null));
  if(!previous||!restore&&(old.lo!==state.lo||old.hi!==state.hi))revealPeriod();
}
const update=delta=>go({...state,...delta},false);
const change=delta=>go({...state,...delta});
function switchMode(mode) {
  if(state.mode===mode)return;
  change({mode});
  $('modes').querySelector('[aria-pressed=true]').focus({preventScroll:true});
}
// When a feature is the current place, carry it as a visible activity filter
// on the model. No single filter can represent two different features.
function childFeature(){
  if(state.view!=='feature')return state.feature||0;
  const index=choices.feature.indexOf(features[state.id].name);
  return index>0 && (!state.feature || state.feature===index)?index:null;
}
function enter(view,id,scope,extra) {
  const current=currentNotice?.item;
  const keep=state.alert!=null && current && scope.some(i=>includes(current,i));
  const selected=keep ? positionOf(current,warnings(scope)) : {};
  if(view==='node' && state.view==='feature' && nodes[id].ref){
    const feature=childFeature();
    if(feature==null && features[state.id].models.includes(id)){
      nodeDetails(id);
      add($('body'),'p','現在の条件ではこの機能に該当する開発記録がありません。');
      button($('body'),'「'+features[state.id].name+'」の範囲を外してモデルを開く',
        ()=>go({view,id,...selected,...extra}),'link','next');
      return;
    }
    if(feature!=null)selected.feature=feature;
  }
  go({view,id,...selected,...extra});
}
const pick=(id,extra)=>enter('node',id,[id],{mode:'map',...(state.emphasis==='topics'?{emphasis:''}:{}),...extra});
function back() {
  if (history.state?.depth) history.back();
  else if(state.mode!=='map') update({mode:'map'});
  else if(state.view!=='all') go({view:'all'},false);
}
function region(i) { enter('area',i,regions[i].models); }
function group(i) { enter('feature',i,features[i].models); }
function crumbs() {
  const trail=$('trail');
  trail.replaceChildren();
  const {view,id}=state;
  const r=view==='area'?id:view==='node'?area(id):-1;
  if (view==='all') add(trail,'strong','プロジェクト全体');
  else button(trail,'全体',()=>go({view:'all'}));
  if (r>=0) {
    if(view==='area')add(trail,'strong',regions[r].name);
    else button(trail,regions[r].name,()=>region(r));
  }
  if (view!=='all' && view!=='area') {
    const title=view==='node' ? (nodes[id].alias || nodes[id].subject || caption(id)) : features[id].name;
    add(trail,'strong',title).title=title;
  }
  trail.lastChild.setAttribute('aria-current','location');
  $('back').disabled=!history.state?.depth && view==='all' && state.mode==='map';
}
function find(q,exactOnly=false) {
  const term=normalize(q).replace(/^(issue|pr)\s*#?\s*(\d+)$/,'$1 #$2');
  const fields=nodes.map(n=>[n.topic_id,n.alias,n.alias && n.kind+' '+n.alias,n.alias && n.label+' '+n.alias,n.url,n.ref?.artifact_id,n.ref?.item_id,n.title,n.path,n.source,
    n.line && n.path+':'+n.line,n.selector,n.ref&&identity(n.ref),n.heading,n.subject].filter(Boolean).map(normalize));
  let ids=all.filter(i=>visibleNode(i)&&fields[i].includes(term));
  let fs=features.map((_,i)=>i).filter(i=>normalize(features[i].name)===term);
  let rs=regions.map((_,i)=>i).filter(i=>normalize(regions[i].name)===term);
  if (!exactOnly && !ids.length && !fs.length && !rs.length && !/^#\d+$/u.test(term)) {
    ids=all.filter(i=>visibleNode(i)&&fields[i].some(v=>v.includes(term)));
    fs=features.map((_,i)=>i).filter(i=>normalize(features[i].name).includes(term));
    rs=regions.map((_,i)=>i).filter(i=>normalize(regions[i].name).includes(term));
  }
  return {ids,fs,rs,count:ids.length+fs.length+rs.length};
}
function search(query='',kind) {
  const body=dialog('モデル・論点・GitHub Issue を検索');
  const input=add(body,'input');
  input.type='search';
  input.placeholder='機能名・論点・ID・ファイル・GitHub #番号';
  input.setAttribute('aria-label','検索語');
  input.value=query;
  const results=add(body,'div');
  function show() {
    const {ids,fs,rs,count}=find(input.value);
    results.replaceChildren();
    const matches=kind ? byKind(ids,kind) : ids;
    for (const i of kind?[]:rs) button(results,'領域　'+regions[i].name,()=>region(i),'entry','layers');
    for (const i of kind?[]:fs) button(results,'機能　'+features[i].name,()=>group(i),'entry','flow');
    if (!count || kind && !matches.length) add(results,'p','一致する項目がありません。別の語で検索できます。');
    for (const i of matches) {
      const n=nodes[i];
      buttonTo(results,i,n.ref?identity(n.ref):n.source || n.path || n.url);
    }
  }
  input.oninput=()=>{kind=undefined;show();};
  input.onkeydown=e=>{
    if (e.key!=='Enter' || e.isComposing || e.keyCode===229) return;
    e.preventDefault();
    if(results.childElementCount===1)results.querySelector('button')?.click();
    else results.querySelector('button')?.focus();
  };
  show();
  input.focus();
}

// Draw only connections that fit between cards. The reference control
// exposes every underlying pair, including connections across a page.
function lines(board,pairs,{arrange,caption}={}) {
  const fan=!arrange;
  const scale=[.8,1,1.2,1.4][state.zoom??1];
  board.style.zoom=scale;
  const zoom=add(tools,'div',null,'zoom');
  const adjust=delta=>update({zoom:(state.zoom??1)+delta});
  const smaller=button(zoom,'−',()=>adjust(-1));
  smaller.setAttribute('aria-label','図を縮小');
  smaller.disabled=scale===.8;
  button(zoom,Math.round(scale*100)+'%',()=>update({zoom:1})).setAttribute('aria-label','図を等倍に戻す');
  const bigger=button(zoom,'＋',()=>adjust(1));
  bigger.setAttribute('aria-label','図を拡大');
  bigger.disabled=scale===1.4;
  const canvas=svg(board,'svg',{class:'wires'});
  const arrow=svg(canvas,'marker',{id:'head',orient:'auto-start-reverse',markerWidth:6,markerHeight:6,refX:5,refY:3});
  svg(arrow,'path',{d:'M0 0L6 3L0 6Z',fill:'#6081ad'});
  const layer=svg(canvas,'g',{});
  const pinnedPair=pairs.find(p=>p.list.includes(edges[state.pin]));
  if(pinnedPair)pinPanel(pinnedPair);
  for(const {from,to} of pairs){
    for(const [src,dest] of [[from,to],[to,from]]){
      if(fan&&src.classList.contains('origin'))continue;
      for(const event of ['pointerenter','pointerleave','focusin','focusout']){
        src.addEventListener(event,()=>dest.classList.toggle('near',event==='pointerenter'||event==='focusin'));
      }
    }
  }
  redraw=()=>{
    layer.replaceChildren();
    const style=getComputedStyle(board);
    arrange?.(style.gridTemplateColumns.split(' ').length);
    const box=board.getBoundingClientRect();
    if(box.width&&box.height)canvas.setAttribute('viewBox',[0,0,box.width,box.height].join(' '));
    let shown=0;
    for (const {from,to,forward,reverse,neutral,stop,list} of pairs) {
      const a=from.getBoundingClientRect(), b=to.getBoundingClientRect();
      const row=Math.abs(a.top-b.top)<2;
      const col=Math.abs(a.left-b.left)<2;
      if (!fan && !row && !col) continue;
      const across=a.right<=b.left || b.right<=a.left;
      const ratio=across ? a.left<b.left : a.top<b.top;
      const x=(across ? ratio?a.right:a.left : a.left+a.width/2)-box.left;
      const y=(across ? a.top+a.height/2 : ratio?a.bottom:a.top)-box.top;
      const u=(across ? ratio?b.left:b.right : b.left+b.width/2)-box.left;
      const v=(across ? b.top+b.height/2 : ratio?b.top:b.bottom)-box.top;
      if (!fan && (across ? Math.abs(u-x)>scale*parseFloat(style.columnGap)+1 : Math.abs(v-y)>scale*parseFloat(style.rowGap)+1)) continue;
      if (fan && !across && !col) continue;
      const h=(x+u)/2, k=(y+v)/2;
      const d=across ? 'M'+x+' '+y+' C'+h+' '+y+' '+h+' '+v+' '+u+' '+v :
        'M'+x+' '+y+' C'+x+' '+k+' '+u+' '+k+' '+u+' '+v;
      const path=svg(layer,'path',{d,class:stop?'stop':neutral?'neutral':'edge'});
      if (forward && !stop && !neutral) path.setAttribute('marker-end','url(#head)');
      if (reverse && !stop && !neutral) path.setAttribute('marker-start','url(#head)');
      const selected=list.includes(edges[state.pin]);
      const names=[from,to].map(b=>b.querySelector('strong').textContent);
      const label=svg(layer,'g',{role:'button',tabindex:0,'aria-pressed':selected,
        'aria-label':names.join(' と ')+' の対応 '+list.length+'件を確認'});
      svg(label,'path',{d,stroke:'transparent','stroke-width':20,fill:'none','pointer-events':'stroke'});
      if (!fan) {
        shown+=list.length;
        const text=state.view!=='all' && list.length===1 ? list[0].why : String(list.length);
        const width=Number.isNaN(Number(text))?36:26;
        svg(label,'rect',{x:h-width/2,y:k-11,width,height:22,rx:7});
        svg(label,'text',{x:h,y:k+4,'text-anchor':'middle'}).textContent=text;
      }
      if(selected)path.classList.add('selected');
      for(const event of ['pointerenter','pointerleave','focus','blur']){
        label.addEventListener(event,()=>{
          for(const el of [path,from,to])el.classList.toggle('near',event==='focus'||event==='pointerenter');
        });
      }
      function choose(){
        if(selected)return unpin();
        update({pin:edges.indexOf(list[0])});
        if(getComputedStyle($('workspace')).gridTemplateColumns.split(' ').length===1)focusNotice();
      }
      label.onclick=choose;
      label.onkeydown=e=>{if (['Enter',' '].includes(e.key)) {e.preventDefault();choose();}};
    }
    if (caption) caption(shown);
  };
  redraw();
}
let pinned=false;
function unpin(){
  update({pin:null});
}
function pinPanel({list,from,to}){
  pinned=true;
  $('contextTitle').textContent='選んだ関係';
  button($('pager'),'',unpin,'arrow','close').setAttribute('aria-label','強調を解除');
  from.classList.add('endpoint');
  to.classList.add('endpoint');
  const box=add(side,'div',null,'connection');
  const names=[from,to].map(el=>el.querySelector('strong').textContent);
  add(box,'strong',names[0]);
  add(box,'span',list.length+'件');
  add(box,'strong',names[1]);
  for(const e of list.slice(0,3)){
    const why=add(side,'div',null,'connectionProof');
    buttonTo(why,e.a);
    add(why,'small',(e.stop?'要確認 · ':e.via?'↓　':'')+e.why,e.stop?'caution':'');
    buttonTo(why,e.b);
    if(e.record)source(why,{path:e.record});
  }
  if(list.length>3)button(side,'すべての対応 '+list.length+'件',()=>showRefs(list),'link','flow');
}
function spark(tile,scope){
  const rows=recordsFor(scope), n=recorded(rows);
  const trend=button(tile,null,()=>enter(scope.view,scope.id,scope.ids,{mode:'trend',metric:'events'}),'spark');
  trend.disabled=childFeature()==null;
  const seq=series(scope,'events');
  trend.setAttribute('aria-label',scope.label+'　記録の推移　'+(n==null?'未観測':n+'件'));
  const total=add(trend,'span');
  add(total,'strong',number(n));
  total.append(' 記録');
  const chart=add(trend,'span',null,'mini');
  const max=Math.max(...seq.map(p=>p.value),1);
  if(seq.every(p=>p.value!=null))scaleLine(chart,seq,max);
  for(const {i,value} of seq){
    if(!value)continue;
    const dot=add(chart,'i');
    dot.style.left=100*(i+.5)/seq.length+'%';
    dot.style.height=Math.max(12,100*value/max)+'%';
    if(i>=state.lo&&i<=state.hi)dot.className='inside';
  }
  icon(trend,'trend');
}
function pairDiagram(parent,e) {
  const row=add(parent,'div',null,'pair');
  buttonTo(row,e.a);
  add(row,'small',e.stop?'ここまで':e.shared?'同じ記録':e.why+' →',e.stop?'amber':'');
  buttonTo(row,e.b);
}
function showRefs(list) {
  const body=dialog('モデルの参照　'+list.length+'件');
  for (const edge of list) pairDiagram(body,edge);
}
// Cover each local model. Grow a page along actual links, retaining nearby
// context across pages and never inferring an edge from a common prefix.
function clusters(scope) {
  const remaining=new Set(scope), pages=[];
  const inside=new Set(scope);
  const next=i=>links[i].filter(l=>l.edge.via && !l.edge.stop).map(l=>l.id);
  const rank=i=>Number(warnings([i]).some(actionable))*100+(nodes[i].ref.kind==='specification'?10:0)
    +next(i).filter(j=>inside.has(j)).length;
  const sorted=scope.map(i=>({i,score:rank(i)})).sort((a,b)=>b.score-a.score).map(x=>x.i);
  while (remaining.size) {
    const page=new Set([sorted.find(i=>remaining.has(i))]);
    while (page.size<6) {
      const around=unique([...page].filter(i=>inside.has(i)).flatMap(next)).filter(i=>!page.has(i));
      const seed=around.find(i=>remaining.has(i)) ?? around.find(i=>inside.has(i)) ??
        around[0] ?? sorted.find(i=>remaining.has(i) && !page.has(i));
      if (seed==null) break;
      page.add(seed);
    }
    for (const i of page) remaining.delete(i);
    pages.push([...page].map(i=>({ids:[i],outside:!inside.has(i)})));
  }
  const index=Math.min(state.page||0,Math.max(0,pages.length-1));
  pager(tools,index,pages.length,page=>update({page,pin:null}));
  return pages[index] || [];
}
function network(cards,scope) {
  const parent=state.view==='feature'?selectedScope():null;
  const inside=new Set(scope);
  const connections=refs.filter(e=>inside.has(e.a) || inside.has(e.b));
  const visible=state.view==='all'?pages(cards,9):cards;
  const groups=new Map();
  for (const card of visible) for (const id of card.ids) groups.set(id,card);
  const pairs=[];
  for (const e of connections) {
    const a=groups.get(e.a), b=groups.get(e.b);
    if (!a || !b || a===b) continue;
    let pair=pairs.find(p=>p.a===a && p.b===b || p.a===b && p.b===a);
    if (!pair) pairs.push(pair={a,b,forward:0,reverse:0,list:[]});
    pair.list.push(e);
    if (pair.a===a) pair.forward++;
    else pair.reverse++;
  }
  // Fit the graph to the actual number of columns, including after rotation.
  const board=add(map,'div',null,'grid n'+Math.min(3,visible.length));
  if(visible.length===7||visible.length===8)board.classList.add('wide');
  let columns;
  function score(items) {
    let sum=0;
    for (const {a,b,forward,reverse} of pairs) {
      const i=items.indexOf(a), j=items.indexOf(b);
      const distance=Math.abs(i%columns-j%columns)+Math.abs(Math.floor(i/columns)-Math.floor(j/columns));
      if (distance===1) sum+=1+Math.log(forward+reverse);
    }
    return sum;
  }
  function arrange(count) {
    if (columns===count) return;
    columns=count;
    const items=visible.slice();
    let best=score(items);
    for (let i=0;i<items.length;i++) for (let j=0;j<i;j++) {
      [items[i],items[j]]=[items[j],items[i]];
      const s=score(items);
      if (s>best) best=s;
      else [items[i],items[j]]=[items[j],items[i]];
    }
    const active=board.querySelector('button:focus');
    board.prepend(...items.map(item=>item.el));
    active?.focus({preventScroll:true});
  }
  for (const item of visible) {
    const {ids,label,open,index}=item;
    const tile=item.el=add(board,'div',null,'tile '+(label?'paint'+index%8:item.outside?'external':''));
    const context=label?scopeAt('area',index):scopeAt('node',ids[0],parent);
    if (label) {
      const b=button(tile,null,open,'openNode');
      b.dataset.node=item.key;
      const emblem=svg(b,'svg',{class:'emblem',viewBox:'0 0 44 44','aria-hidden':'true'});
      for (const y of [12,6,0]) {
        svg(emblem,'path',{fill:y?'var(--pigment)':'var(--shade)',opacity:y===6?.65:1,
          d:'M2 '+(y+14)+'l20 -10 20 10v4l-20 10 -20 -10Z'});
      }
      svg(emblem,'path',{fill:'white',d:'M9 14 22 7 35 14 22 21Z'});
      svg(emblem,'path',{fill:'var(--pigment)',d:'M15 14 22 10 29 14 22 18Z'});
      add(b,'strong',label);
      add(b,'small',ids.length+' モデル　'+ids.filter(i=>nodes[i].ref.kind==='specification').length+' 仕様');
      icon(b,'next');
    } else {
      const n=nodes[ids[0]];
      const b=buttonTo(tile,ids[0],item.outside?'範囲外 · '+regions[area(ids[0])].name:n.subject+' · '+n.state,'openNode');
      if(scenariosFor(ids[0]).length&&!state.hide)add(b,'small','条件と処理 ›','flowHint');
    }
    spark(tile,context);
    const foot=add(tile,'div',null,'tileFoot');
    const marked=mark(foot,ids);
    if(marked){
      tile.classList.toggle('marked',foot.classList.contains('marked'));
      const hint=foot.firstChild;
      const list=marked;
      const flagButton=button(foot,null,()=>list.length===1?notice(dialog('確認ポイント'),list[0]):alertDialog(list),'signal');
      flagButton.append(hint);
      flagButton.setAttribute('aria-label',context.label+'　'+hint.textContent);
    }
    if (state.emphasis==='checks') {
      const missing=ids.filter(i=>!checked(i)).length;
      const unverified=ids.filter(noResult).length;
      add(foot,'small','対応なし '+missing+' · 結果未確認 '+unverified,'proof');
    } else if(!marked){
      const cross=connections.filter(e=>ids.includes(e.a)!==ids.includes(e.b));
      if(cross.length)button(foot,'参照 '+cross.length,()=>showRefs(cross),'link','flow');
      else add(foot,'small','外部の参照記録なし');
    }
    if(label){
      const issues=byKind(relatedTo(ids),'issue');
      if(issues.length){
        const b=button(foot,'GitHub '+issues.length+'件',()=>{
          const body=dialog(label+'の GitHub Issue');
          for(const id of issues)buttonTo(body,id,nodes[id].gaps.join(' · '));
        },'link','issue');
        b.title=label+'の GitHub Issue '+issues.length+'件';
        b.setAttribute('aria-label',b.title);
      }
    }
  }
  if (!visible.length) add(map,'p','表示できるモデルがありません。論点や Wiki、GitHub Issue は下の種別から探せます。','blank');
  const note=add(map,'div',null,'legend');
  const key=add(note,'small');
  lines(board,pairs.map(p=>({...p,from:p.a.el,to:p.b.el})),{arrange,caption(shown) {
    key.textContent=shown?'矢印は参照先。線上のラベルで根拠を表示　·　図に'+shown+'件':
      connections.length?'この図の外にも参照があります':'この範囲の現行の参照は未確認です';
  }});
  if (connections.length) button(note,'全参照 '+connections.length+'件 ↗',()=>showRefs(connections),'link');
}
function overview() {
  const {view,id}=state;
  const global=view==='all', feature=view==='feature';
  const group=global ? null : (feature?features:regions)[id];
  const scope=group?.models || models;
  const title=global?'プロジェクト全体':group.name;
  const count=warnings(scope);
  const sub=[global?regions.length+' 領域':'',scope.length+' モデル',
    scope.filter(i=>nodes[i].ref.kind==='specification').length+' 仕様'].filter(Boolean).join('　/　');
  heading(title,sub,global?'領域の関係':feature?'機能内の関係':'領域内の関係','確認ポイント');
  let cards;
  if (global) {
    cards=regions.map((g,i)=>({ids:g.models,label:g.name,key:'r'+i,index:i,open:()=>region(i)}));
  } else cards=clusters(scope);
  if (!global && scope.length===1) {
    button(tools,'モデルと根拠へ',()=>pick(scope[0]),'link','flow');
    neighborhood(scope[0]);
  } else network(cards,scope);
  if(!pinned){
    if (state.emphasis==='checks') checkSummary(scope);
    else attention(global?alerts:count,scope);
  }
  ribbon(global?all:unique([...scope,...relatedTo(scope).filter(i=>!nodes[i].ref)]));
  const nearby=features.filter(f=>f.models.some(i=>scope.includes(i)));
  if (nearby.length) button(tools,'機能から探す　'+nearby.length,()=>featureMenu(nearby),'link','flow');
}
function featureMenu(list) {
  const body=dialog('記録された機能');
  for (const f of list) button(body,f.name+'　·　'+f.models.length+' モデル',()=>group(features.indexOf(f)),'entry','flow');
}

// Only an explicit model can extend a route. A shared file, historical
// observation or disputed correspondence is not a transitive dependency.
function routes(root) {
  const paths=new Map();
  for (const {id,edge} of links[root]) {
    if (id===root) continue;
    if (!paths.has(id)) paths.set(id,{id,direct:[]});
    const p=paths.get(id);
    p.direct.push(edge);
    if (!p.edge || p.edge.stop) p.edge=edge;
  }
  if (state.related) for (const {id:via,edge} of [...paths.values()]) {
    if (!nodes[via].ref || edge.stop || edge.shared && nodes[root].kind==='wiki') continue;
    for (const {id,edge:next} of links[via]) {
      if (id===root || next.stop || paths.has(id) || next.shared && nodes[id].kind==='wiki') continue;
      paths.set(id,{id,via,edge:next});
    }
  }
  return [...paths.values()];
}
const showPath=p=>!state.hide || nodes[p.id].kind!=='impl';
function pathDiagram(parent,root,p) {
  if (p.via==null) {
    for (const edge of p.direct) {
      pairDiagram(parent,edge);
      if (edge.stop || edge.record) add(parent,'small',edge.why);
      if (edge.record) source(parent,{path:edge.record});
    }
  } else {
    add(parent,'small','モデル経由 · '+p.edge.why);
    const row=add(parent,'div',null,'pair');
    for (const i of [root,p.via,p.id]) buttonTo(row,i);
  }
}
function pathsDialog(root,paths) {
  const body=dialog('確認先　'+paths.length+'件');
  for (const p of paths) pathDiagram(body,root,p);
}
function neighborhood(root) {
  const paths=routes(root);
  const direct=paths.filter(p=>p.via==null), via=paths.filter(p=>p.via!=null && showPath(p));
  const filter=state.filter;
  const graph=add(map,'div',null,'fan');
  const left=add(graph,'div',null,'lane left'), center=add(graph,'div',null,'lane center'), right=add(graph,'div',null,'lane right');
  const base=buttonTo(center,root,nodes[root].state,'tile origin');
  mark(base,[root]);
  base.onclick=()=>nodeDetails(root);
  const pairs=[];
  function laneOf(p) {
    const n=nodes[p.id];
    return ['issue','wiki','pr','topic'].includes(n.kind) || n.ref && p.edge.b===root ? left:right;
  }
  const selected=filter?direct.filter(p=>nodes[p.id].kind===filter):direct;
  function neighbor(lane,items) {
    const {id,edge}=items[0];
    const kind=nodes[id].kind, folded=items.length>1;
    const stopped=items.every(p=>p.edge.stop);
    const sub=stopped?'ここまで · '+edge.why:edge.shared?'記録を共有':edge.via ?
      (edge.b===root?'参照元 · ':'参照先 · ')+edge.why:edge.why;
    const b=folded?button(lane,null,()=>pick(root,{filter:kind}),'tile bundle',kind)
      :buttonTo(lane,id,sub,'tile');
    if (folded) {
      add(b,'strong',kinds[kind]+'　'+items.length+'件');
      add(b,'small',stopped?'ここまで':(items.some(p=>p.edge.stop)?'要確認を含む':'個別に見る')+' ›');
    }
    if (stopped) b.classList.add('past');
    if (!showPath(items[0])) {
      b.classList.add('concealed');
      b.inert=true;
      return;
    }
    pairs.push({from:base,to:b,list:items.flatMap(p=>p.direct),stop:stopped,neutral:!edge.via,forward:edge.a===root,reverse:edge.b===root});
  }
  if (filter) {
    button(tools,'全種別',()=>update({filter:'',page:0}),'link');
    for (const [i,p] of pages(selected).entries()) neighbor(i%2?right:left,[p]);
  } else for (const lane of [left,right]) {
    const items=selected.filter(p=>laneOf(p)===lane);
    if (items.length<=3) for (const p of items) neighbor(lane,[p]);
    else for (const kind of unique(items.map(p=>nodes[p.id].kind))) neighbor(lane,items.filter(p=>nodes[p.id].kind===kind));
  }
  if (!selected.length) add(center,'small','ここから先の直接の対応は未確認です。','muted');
  lines(graph,pairs);
  const bar=add(map,'div',null,'legend');
  const shown=direct.filter(showPath);
  button(bar,'直接 '+shown.length+'件',()=>pathsDialog(root,shown),'link');
  if (state.related) button(bar,'モデル経由 '+via.length+'件',()=>pathsDialog(root,via),'link');
  add(bar,'small','矢印はモデルの参照先です。破線は記録上の対応です。');
  if (via.length) {
    const strip=add(map,'div',null,'via');
    const index=Math.min(state.via||0,via.length-1);
    const nav=add(strip,'div',null,'tools');
    pager(nav,index,via.length,i=>update({via:i}));
    pathDiagram(strip,root,via[index]);
  }
}
function ribbon(ids,root) {
  for (const [kind,name] of Object.entries(kinds)) {
    if (kind==='impl' && state.hide) continue;
    const matches=byKind(ids,kind);
    if (!matches.length) continue;
    const b=button($('ribbon'),name+' '+matches.length,()=>{
      if (matches.length===1) return pick(matches[0]);
      if (root!=null) return pick(root,{filter:kind});
      const body=dialog(name+'　'+matches.length+'件');
      for (const id of matches) buttonTo(body,id,nodes[id].ref?identity(nodes[id].ref):nodes[id].path || nodes[id].url);
    },'sourceKey '+kind,kind);
    if (kind===state.filter) b.setAttribute('aria-pressed','true');
  }
}
function metadata(parent,id) {
  const n=nodes[id];
  add(parent,'small',[n.label,n.version,n.state].filter(Boolean).join(' · '),'cap');
  add(parent,'h3',n.title);
  if (n.ref) add(parent,'small',identity(n.ref),'mono');
  if (n.selector) add(parent,'p',n.selector+' · '+n.target);
  source(parent,n,n.url?'GitHubで開く':null);
  if (n.kind==='impl' && !n.line) add(parent,'small','対応はファイル単位です。');
  if (n.kind==='test') for (const {id:i,edge} of links[id]) {
    add(parent,'small',nodes[i].subject+' · '+edge.why+(edge.stop?' · 現行版は未確認':''));
    if (edge.record) source(parent,{path:edge.record});
  }
  for (const g of n.gaps || []) add(parent,'small',g,'caution');
}
function nodeDetails(id) {
  const body=dialog('原典と識別子');
  metadata(body,id);
  const paths=routes(id).filter(showPath);
  if (paths.length) button(body,'直接・関連の根拠を見る',()=>pathsDialog(id,paths),'primary');
}
function nodeView() {
  const {id,related}=state, n=nodes[id], flows=scenariosFor(id);
  const showFlow=flows.length && state.flow!=null && !state.hide;
  heading(n.alias || (n.ref ? n.domain+' / '+n.subject : caption(id)),
    n.ref?n.title:[n.label,n.selector || n.heading || n.path || n.title].filter(Boolean).join('　'),
    showFlow?'条件と処理の流れ':'周囲との関係',showFlow?'実装とテスト':'原典と確認ポイント');
  if (flows.length && !state.hide) {
    toggle($('actions'),'関係図',!showFlow,()=>update({flow:undefined,step:0}));
    toggle($('actions'),'条件と処理',showFlow,()=>update({flow:0,step:0}));
  }
  if(n.ref)button(tools,'並べて照合',()=>collate(id),'choice','compare');
  if (showFlow) flowView(flows);
  else {
    toggle(tools,'直接のみ',!related,()=>update({related:false,via:0}));
    toggle(tools,'関連先まで',related,()=>update({related:true,via:0}));
    neighborhood(id);
    if(!pinned){
      const list=warnings([id]);
      if (state.emphasis==='checks' && n.ref) checkSummary([id]);
      else if (list.length) {
        attention(list,[id]);
        button(side,'原典と識別子',()=>nodeDetails(id),'link',n.kind);
      } else metadata(side,id);
    }
    if (flows.length && !state.hide) button(side,'条件の違いを見る',()=>update({flow:0,step:0}),'primary','flow');
  }
  ribbon(unique(links[id].map(l=>l.id)),id);
  button($('footer'),'原典と識別子',()=>nodeDetails(id),'link',n.kind);
}
// Compare only sources registered against the selected model. A stopped
// correspondence is visible as a question, not an effective dependency.
function collate(root){
  const scope=routes(root).filter(p=>p.via==null&&showPath(p));
  const docs=[root,...scope.map(p=>p.id)];
  const entries=docs.map(i=>[i,nodes[i].label+' · '+caption(i)]);
  const flow=scenariosFor(root)[state.flow??0];
  function first(kind){
    const matching=docs.filter(i=>nodes[i].kind===kind);
    const target=kind==='impl'?flow?.steps[state.step||0]:kind==='test'?flow?.tests[0]:null;
    return matching.find(i=>target?.path && nodes[i].path===target.path)??matching[0];
  }
  const pair=state.flow!=null?[first('impl'),first('test')]:[first('wiki'),first('impl')??first('issue')??first('test')];
  pair[0]??=root;
  pair[1]??=docs.find(i=>i!==pair[0]);
  const body=dialog('照合　·　'+caption(root),'pairDialog');
  if(flow&&!state.hide)add(body,'p','記録した条件　·　'+flow.condition);
  const layout=add(body,'div',null,'reading');
  for(const [index,selected] of pair.entries()){
    const panel=add(layout,'div',null,'document');
    if(selected==null){
      add(panel,'p','比較できる直接の対応は未確認です。','blank');
      continue;
    }
    const picker=selectOne(panel,index?'右の資料':'左の資料',entries,selected,value=>show(+value));
    const block=add(panel,'div',null,'passage');
    function show(id){
      pair[index]=id;
      block.replaceChildren();
      const n=nodes[id],route=scope.find(p=>p.id===id);
      if(route)for(const e of route.direct){
        add(block,'small',(e.historical?'当時の記録　':e.stop?'要確認　':'')+e.why,e.stop?'caution':'cap');
        if(e.record)source(block,{path:e.record});
      }
      metadata(block,id);
      if(n.kind==='wiki')add(block,'small',n.heading+'　·　L'+n.line);
      if(flow && n.kind==='impl'){
        for(const [i,step] of flow.steps.entries())if(step.path===n.path){
          const el=button(block,null,()=>update({flow:state.flow??0,step:i}),'snippet');
          add(el,'small','手順 '+(i+1)+'　·　'+step.label);
          if(step.code)add(el,'code',step.code);
          if(i===(state.step||0))el.classList.add('selected');
        }
      }
      if(flow && n.kind==='test' && !state.hide){
        for(const t of flow.tests)if(t.path===n.path){
          add(block,'p',t.label);
          source(block,t);
        }
      }
      if(n.kind==='test'&&!route.direct.some(e=>!e.stop&&['passed','failed'].includes(e.check)))
        add(block,'p','この版の実行結果は未確認です。');
      if(id!==root)button(block,'この項目の関係へ',()=>pick(id),'link','flow');
      picker.title=picker.selectedOptions[0].text;
      for(const [i,s] of [...layout.querySelectorAll('select')].entries()){
        for(const option of s.options)option.disabled=+option.value===pair[1-i];
      }
    }
    show(selected);
  }
}
function flowView(flows) {
  const active=flows[state.flow] || flows[0];
  for (const [i,flow] of flows.entries()) toggle(tools,flow.condition,flow===active,()=>update({flow:i,step:0}));
  const scene=add(map,'div',null,'scene');
  add(scene,'small','処理順　→　原典に基づく説明。実行結果は変わりません。');
  const stages=add(scene,'div',null,'stages');
  const code=add(side,'div',null,'code');
  const index=state.step||0;
  const row=add(scene,'div',null,'flowControl');
  add(row,'small','手順 '+(index+1)+' / '+active.steps.length);
  transport(row,'flow',index,active.steps.length,(step,replace)=>replace?update({step}):change({step}));
  stages.before(row);
  for (const [i,step] of active.steps.entries()) {
    const pos='0'+(i+1);
    const b=button(stages,'',()=>update({step:i}),'stage');
    b.setAttribute('aria-pressed',String(index===i));
    add(b,'small',pos.slice(-2)+' · '+(step.line?'L'+step.line:'ファイル単位'));
    add(b,'strong',step.label);
    const c=button(code,'',()=>update({step:i}));
    c.setAttribute('aria-pressed',String(index===i));
    add(c,'small',(step.path || step.url).split('/').pop()+(step.line?':'+step.line:''));
    add(c,'code',step.code || step.label);
  }
  add(scene,'h3','この条件で参照したテスト');
  if (!active.tests.length) add(scene,'p','この経路とテストの対応は未確認です。');
  for (const t of active.tests) {
    const trace=add(scene,'div',null,'testTrace');
    icon(trace,'test');
    add(trace,'strong',t.label);
    source(trace,t);
    add(trace,'small',t.registered?'現行版のテストファイル。実行結果は別に確認してください。':
      '参考資料。現行モデルの検査との対応は未確認です。',t.registered?'':'amber');
  }
  add(side,'h3',active.steps[index].label);
  source(side,active.steps[index]);
  if (active.path) source(side,active,'条件の出典（Wiki）');
  button(side,'仕様の関係に戻る',()=>update({flow:undefined}),'primary','model');
}

function checkSummary(scope) {
  $('contextTitle').textContent='テストの対応';
  const rows=[['現行版の対応なし',scope.filter(i=>!checked(i))],['結果未確認を含む',scope.filter(noResult)],
    ['失敗を含む',scope.filter(i=>links[i].some(l=>l.edge.check==='failed' && !l.edge.stop)),true]];
  for (const [label,ids,failed] of rows) {
    const warn=failed && ids.length;
    const b=button(side,label,()=>{
      const body=dialog(label);
      for (const i of ids) buttonTo(body,i,nodes[i].gaps.join(' · '));
    },warn?'stat marked':'stat',warn?'warn':'test');
    add(b,'strong',ids.length);
    b.disabled=!ids.length;
  }
  add(side,'small','モデル単位。テストごとの結果は重複します。対応がない場合、検査が必要かも原典で確認してください。');
  if (scope.length===1) for (const {id,edge} of links[scope[0]]) if (edge.check) buttonTo(side,id,edge.why);
}
// Positions in the URL are local to a view. Carry the actual warning
// across a change of scope, then find it among the visible entries.
function visibleNotices(list,emphasis) {
  if (emphasis==='versions') return list.filter(versionAlert);
  return list.some(actionable) ? list.filter(actionable) : list;
}
function positionOf(a,list,emphasis=state.emphasis) {
  if (!actionable(a)) emphasis='versions';
  else if (emphasis==='checks') emphasis='warnings';
  return {emphasis,alert:visibleNotices(list,emphasis).indexOf(a)};
}
function notice(parent,a) {
  const {category,evidence,targets}=a;
  flag(parent,a);
  add(parent,'h3',alertTitle(a));
  const compare=add(parent,'div',null,'compare');
  for (const ref of evidence.slice(0,2)) {
    const item=add(compare,'div');
    add(item,'strong',ref.label);
    source(item,ref);
  }
  if (evidence.length>2 || a.path) {
    const extra=add(parent,'details');
    add(extra,'summary','ほかの出典と経緯');
    for (const ref of evidence.slice(2)) source(extra,ref,ref.label);
    if (a.path) source(extra,a);
  }
  if (category==='conflict') add(parent,'p',a.question || (a.comparison==='unknown'?'資料の差を判断できません。原典を確認してください。':
    '資料の時点と適用範囲を確認してください。この比較から採用方針は決まりません。'));
  if (['version','unknown'].includes(category)) add(parent,'small','版の一致を確認できないため、この記録から現在の対応はたどれません。');
  if (category==='history') add(parent,'small','経緯の参照用。現行の判断には含めていません。');
  for (const id of targets) {
    const n=nodes[id];
    const b=buttonTo(parent,id,n.ref?n.domain+' / '+n.subject:n.state,'entry compact');
    if (state.view==='node' && state.id===id) b.onclick=()=>nodeDetails(id);
  }
  if (!targets.length) add(parent,'small','対象モデルとの対応は未確認です。');
}
function attention(local,scope) {
  const list=visibleNotices(local,state.emphasis);
  if (!list.length) {
    add(side,'h3','該当する警告の記録なし');
    add(side,'p','記録した範囲の表示です。すべての文書・Issueを照合したとは限りません。');
    if (scope.length===1) metadata(side,scope[0]);
    else checkSummary(scope);
    return;
  }
  if (list.length<local.length && state.emphasis!=='versions') {
    const secondary=local.filter(a=>!actionable(a));
    button($('footer'),'版不明・適用外 '+secondary.length,()=>alertDialog(secondary,local),'link','info');
  }
  const i=Math.min(state.alert||0,list.length-1);
  pager($('pager'),i,list.length,alert=>update({alert}));
  const current=list[i];
  currentNotice={item:current,local};
  if (actionable(current)) {
    const preview=button($('quick'),null,()=>notice(dialog('警告の詳細'),current),'marked');
    preview.setAttribute('aria-haspopup','dialog');
    const cap=add(preview,'span',null,'cap');
    flag(cap,current);
    add(cap,'strong',alertTitle(current));
    icon(preview,'next');
    if (current.evidence.length) add(preview,'small',current.evidence.slice(0,2).map(s=>s.label).join('　/　'));
  }
  const row=add(side,'div',null,'tabs');
  for (const label of unique(list.map(alertLabel))) {
    const subset=list.filter(a=>alertLabel(a)===label);
    if (subset.length<list.length) toggle(row,label+' '+subset.length,alertLabel(current)===label,()=>{
      if (!subset.includes(current)) update({alert:list.indexOf(subset[0])});
      focusNotice();
    });
  }
  if (!row.childElementCount) row.remove();
  notice(side,current);
  if (list.length>1) button(side,'確認ポイントを選ぶ　'+list.length,()=>alertDialog(list,local),'link','next');
}
function focusNotice() {
  $('contextTitle').focus({preventScroll:true});
  $('contextTitle').scrollIntoView({block:'start'});
}
function alertDialog(list,local) {
  const body=dialog((list.every(actionable)?'警告一覧':'確認ポイント')+'　'+list.length+'件');
  add(body,'p','資料の差や参照した版のずれを表示します。全資料の自動監査は行いません。');
  for (const a of list) {
    const b=button(body,null,()=>{
      if (local) update(positionOf(a,local));
      else go({view:'all',mode:'map',...positionOf(a,alerts,'warnings')});
      focusNotice();
    },'entry');
    flag(b,a);
    add(b,'strong',alertTitle(a));
    add(b,'small',a.targets.map(i=>nodes[i].ref?regions[area(i)].name+' / '+nodes[i].subject:caption(i)).join(' · ') || '対象モデルとの対応は未確認');
  }
}
function render(){
  currentNotice=undefined;
  for(const id of ['map','actions','quick','controls','pager','inspector','ribbon','footer','filters','axis','modes'])$(id).replaceChildren();
  redraw=()=>{};
  pinned=false;
  document.body.dataset.view=state.view;
  document.body.dataset.mode=state.mode;
  for(const [key,[title,symbol]] of Object.entries(modes)){
    const b=button($('modes'),title,()=>switchMode(key),'mode',symbol);
    b.dataset.mode=key;
    b.setAttribute('aria-pressed',String(state.mode===key));
  }
  crumbs();
  const primary=state.mode==='map';
  const scope=selectedScope();
  const records=recordsFor(scope);
  filterBar();
  if(primary){
    if(nodes[state.id]?.kind==='topic'&&state.view==='node')topicHistory(state.id);
    else {
      const items=latestTopics(scope);
      if(state.emphasis==='topics')topicBoard(scope,items);
      else{
        const b=button($('actions'),'論点ベース'+(items?'　'+items.length:''),()=>change({emphasis:'topics',page:0}),'choice topicLink','topic');
        if(items?.length)add(b,'span','未決 '+items.filter(e=>openTopic(e.topic)).length,'chip');
        if(state.view==='node')nodeView();
        else overview();
      }
    }
  }else if(state.mode==='people')peopleView(scope,records);
  else if(state.mode==='compare')compareView(scope,records);
  else trendView(scope,records);
  document.title=scope.label+'｜'+modes[state.mode][0]+' · '+project;
  $('announce').textContent=document.title+'　'+rangeName()+'　'+(recorded(records)==null?'未観測':records.length+'件');
  const major=alerts.filter(actionable);
  if(major.length && primary){
    const label=state.view==='all' && !['checks','versions'].includes(state.emphasis)?'警告一覧':'全体の警告';
    button($('actions'),label+' '+major.length+'件',()=>alertDialog(major),'warning','warn').setAttribute('aria-haspopup','dialog');
  }
  if(state.hide||state.emphasis||state.view!=='all'||activeFilters())button($('footer'),'全体に戻る',reset,'link','layers');
  if(timeline.architecture)add($('footer'),'small','比較対象は仕様などの記録です。C4の構成要素とその関係は集計に含めません。');
  add($('footer'),'small','登録した資料の範囲　·　'+(asOf||'基準日不明'));
  $('options').classList.toggle('active',!!(state.hide||state.emphasis));
  $('recent').disabled=!recent.length;
  drawAxis(records);
  const jump=button(tools,'',focusNotice,'jump','down');
  jump.setAttribute('aria-label','詳細へ移動');
  const up=button($('pager'),'',()=>{
    $('workspace').scrollIntoView({block:'start'});
    $('title').focus({preventScroll:true});
  },'jump','up');
  up.setAttribute('aria-label','図へ戻る');
  // Panel content can change the available area without a window resize.
  redraw();
}
function locate() {
  const body=dialog('現在地と領域');
  const r=state.view==='area'?state.id:state.view==='node'?area(state.id):-1;
  const places=add(body,'div',null,'places');
  regions.forEach((g,i)=>toggle(places,g.name+' · '+g.models.length,i===r,()=>region(i)));
  add(body,'h3',$('title').textContent);
  if (state.view==='node') metadata(body,state.id);
  const a=add(body,'a','この位置のリンク','source');
  a.href=location.href;
  add(body,'small','同じHTMLで再現できます。リンク先をコピーして続きの依頼に使えます。');
}
function options() {
  const body=dialog('表示の調整');
  for (const [k,v] of Object.entries({'':'通常','checks':'テストの対応と抜け',versions:'版の違いと不明点',warnings:'確認ポイント'})) {
    toggle(body,v,state.emphasis===k,()=>{
      const index=currentNotice ? visibleNotices(currentNotice.local,k).indexOf(currentNotice.item) : 0;
      update({emphasis:k,alert:Math.max(0,index),flow:undefined});
    });
  }
  toggle(body,'実装を隠す',state.hide,()=>update({hide:!state.hide,filter:'',flow:undefined}));
  button(body,'記録された機能から探す',()=>featureMenu(features),'entry','flow');
  button(body,'絞り込みを解除して全体に戻る',reset,'primary','layers');
}
$('project').textContent=project;
$('revision').textContent=commit?commit.slice(0,8):'ローカル';
$('back').onclick=back;
$('home').onclick=reset;
$('options').onclick=options;
$('locate').onclick=locate;
$('find').onclick=()=>search();
$('recent').onclick=()=>{
  const body=dialog('最近見た項目');
  for (const id of recent) if(visibleNode(id))buttonTo(body,id,nodes[id].path);
};
$('dismiss').onclick=()=>$('dialog').close();
$('help').onclick=()=>{
  const body=dialog('図の読み方と調査範囲');
  add(body,'p',project+'　·　'+(repo?repo+' @ '+commit:'ローカルの入力。ファイルはパスで表示します。'));
  add(body,'p','名前で内側の関係へ、折れ線で推移へ、矢印と警告で根拠へ進めます。期間は下の棒か日付から変更できます。Shiftを押しながら別の棒を選ぶと範囲を広げます。');
  add(body,'p','図は今回の入力です。期間と人・役割・重要度・機能で絞るのは開発記録です。— は未観測、0 は記録のある区間で該当なし。細かい時刻はUTCです。');
  add(body,'p','領域はWikiまたはモデルIDでまとめています。機能は同じ版を記録した活動から選べます。複数の機能に含まれるモデルは全体で1件と数えます。');
  add(body,'p','矢印はモデル間の参照方向です。破線は対応、黄土色の点線は参照を止める箇所です。記録やファイルの共有から依存や採択を推定しません。');
  add(body,'p','論点は同じ問いの最新版を1件とし、資料の差や版の警告とは分けます。GitHub Issue の現況や稼働環境の動作は原典で確認してください。検査の定義は合格の証拠になりません。');
  for (const gap of gaps) add(body,'small',gap,'caution');
  for (const [k,name] of Object.entries(kinds)) button(body,name+'　'+byKind(all,k).length,()=>search('',k),'entry',k);
};
document.addEventListener('keydown',e=>{
  if(e.isComposing || modal.open)return;
  if(e.key==='Escape' && timer){stopPlay();return;}
  if(e.target.matches('select,input'))return;
  if(((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k')||e.key==='/'){e.preventDefault();search();}
  else if(e.key==='Escape') {
    if(state.mode==='map' && state.pin!=null)unpin();
    else back();
  }else if(e.target.closest('#modes') && ['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();
    const keys=Object.keys(modes);
    switchMode(keys[(keys.indexOf(state.mode)+(e.key==='ArrowLeft'?keys.length-1:1))%keys.length]);
  }
});
new ResizeObserver(()=>redraw()).observe(map);
window.addEventListener('popstate',event=>start(event.state?.pos||{}));
if('scrollRestoration' in history)history.scrollRestoration='manual';
// A fragment only selects existing data. Never treat it as a path, markup or a query.
function restored(){
  const q=new URLSearchParams(location.hash.slice(1));
  if(!q.has('view'))return;
  const view=q.get('view'), id=Number(q.get('id'));
  const group=view==='area'?regions[id]:view==='feature'?features[id]:null;
  if(!(view==='all'||view==='node'&&nodes[id]||group||view==='trend'||view==='changes'))return;
  const mode=view==='trend'?'trend':view==='changes'?'compare':q.get('mode');
  // An omitted split or endpoint in a shared view means it was cleared.
  const next={view:group||view==='node'?view:'all',related:q.get('related')==='true',hide:q.get('hide')==='true',
    split:null,fromSnap:null,toSnap:null};
  if(group||view==='node')next.id=id;
  if(Object.hasOwn(modes,mode))next.mode=mode;
  if(Object.hasOwn(kinds,q.get('filter')))next.filter=q.get('filter');
  if(['checks','warnings','versions','topics'].includes(q.get('emphasis')))next.emphasis=q.get('emphasis');
  if(Object.hasOwn(metrics,q.get('metric')))next.metric=q.get('metric');
  if(Object.hasOwn(groupsBy,q.get('split')))next.split=q.get('split');
  for(const k of ['alert','flow','step','page','via','pin','zoom','lo','hi','person','importance','role','feature','fromSnap','toSnap']){
    if(/^\d{1,7}$/u.test(q.get(k)))next[k]=Number(q.get(k));
  }
  if(next.pin!=null && !edges[next.pin])delete next.pin;
  if(next.zoom>3)delete next.zoom;
  if(next.flow!=null && (next.view!=='node'||next.hide||!scenariosFor(id)[next.flow]))delete next.flow;
  if(next.flow!=null && !scenariosFor(id)[next.flow].steps[next.step])next.step=0;
  return next;
}
function start(pos){
  const {focus,related,hide,emphasis,scenario}=data;
  const base={...initialSelection(),view:'all',related,hide,emphasis};
  const restoredState=restored();
  if(restoredState)return go(validSelection({...initialSelection(),...restoredState}),false,pos);
  if(focus){
    const {ids,fs,rs,count}=find(focus,timeline.focusFeatures?.length>0);
    if(count===1){
      if(rs.length)return go({...base,view:'area',id:rs[0]},false);
      if(fs.length)return go({...base,view:'feature',id:fs[0]},false);
      const id=ids[0], flow=scenariosFor(id).findIndex(f=>f.condition===scenario);
      go({...base,view:'node',id,flow:flow<0?undefined:flow},false);
      if(scenario && flow<0)add(side,'p','指定した条件の記録がありません。','caution');
      return;
    }
    if(!count && timeline.focusFeatures?.length===1){
      const feature=choices.feature.indexOf(timeline.focusFeatures[0]);
      if(feature>0)return go({...base,feature},false);
    }
  }
  go(base,false);
  if(focus)search(focus);
}
