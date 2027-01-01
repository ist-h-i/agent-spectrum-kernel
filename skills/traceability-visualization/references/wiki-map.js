const $ = id => document.getElementById(id);
const data = JSON.parse($('data').textContent);
const {project,asOf,repo,commit,nodes,edges,gaps,regions,features,scenarios,alerts,timeline,before} = data;
const kinds = {model:'モデル',wiki:'Wiki',issue:'Issue',pr:'PR',topic:'内部論点',impl:'実装・定義',test:'テスト'};
const categories = {conflict:'資料の差',failed:'テスト失敗',version:'版違い',pending:'判断・反映待ち',withdrawn:'見送り・撤回',unknown:'版不明',history:'現行の適用外'};
const all = nodes.map((_,i)=>i), models = all.filter(i=>nodes[i].ref);
const links = nodes.map(()=>[]);
for (const edge of edges) {
  links[edge.a].push({id:edge.b,edge});
  links[edge.b].push({id:edge.a,edge});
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
const byKind = (list,k)=>list.filter(i=>nodes[i].kind===k);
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
  return true;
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
  pager($('controls'),page,Math.ceil(list.length/size),i=>update({page:i}));
  return list.slice(page*size,(page+1)*size);
}
function dialog(title) {
  $('dialogTitle').textContent=title;
  $('body').replaceChildren();
  if (!$('dialog').open) $('dialog').showModal();
  $('body').scrollTop=0;
  return $('body');
}

// All links stay in this immutable snapshot. A URL fragment can select
// existing IDs or controls; it never contains HTML, paths or external URLs.
const historyStack=[], recent=[], map=$('map'), side=$('inspector'), tools=$('controls');
const settings=()=>({related:state.related,hide:state.hide,emphasis:state.emphasis});
let state={}, currentNotice, redraw=()=>{};
const reset=()=>go({view:'all',related:false,hide:false,emphasis:''});
function go(next,remember=true,focus) {
  if ($('dialog').open) $('dialog').close();
  if (remember && state.view) historyStack.push({state,focus:document.activeElement?.dataset.node,scroll:scrollY});
  state={...settings(),...next};
  // Visiting a cycle reuses the same node, without recursive traversal.
  if (state.view==='node') {
    const old=recent.indexOf(state.id);
    if (old>=0) recent.splice(old,1);
    recent.unshift(state.id);
  }
  render();
  const hash=new URLSearchParams();
  for (const [key,v] of Object.entries(state)) if (v || v===0) hash.set(key,v);
  history.replaceState(null,'','#'+hash);
  if (focus) {
    scrollTo(0,focus.scroll);
    const target=focus.focus!=null && document.querySelector('[data-node="'+focus.focus+'"]');
    (target || $('title')).focus({preventScroll:true});
  } else {
    scrollTo(0,0);
    $('title').focus({preventScroll:true});
  }
}
const update=delta=>go({...state,...delta},false);
function enter(view,id,scope,extra) {
  const current=currentNotice?.item;
  const keep=state.alert!=null && current && scope.some(i=>includes(current,i));
  const selected=keep ? positionOf(current,warnings(scope)) : {};
  go({view,id,...selected,...extra});
}
const pick=(id,extra)=>enter('node',id,[id],extra);
function back() {
  const last=historyStack.pop();
  if (last) go(last.state,false,last);
  else reset();
}
function region(i) { enter('area',i,regions[i].models); }
function group(i) { enter('feature',i,features[i].models); }
function crumbs() {
  const trail=$('trail');
  trail.replaceChildren();
  const {view,id}=state;
  const r=view==='area'?id:view==='node'?area(id):-1;
  button(trail,'全体',reset);
  if (r>=0) button(trail,regions[r].name,()=>region(r));
  if (view!=='all' && view!=='area') {
    const title=view==='node' ? (nodes[id].alias || nodes[id].subject || caption(id)) : $('title').textContent;
    add(trail,'strong',title);
  }
  trail.lastChild.setAttribute('aria-current','location');
  $('back').disabled=!historyStack.length && view==='all';
}
function find(q,exactOnly=false) {
  const term=normalize(q);
  const fields=nodes.map(n=>[n.alias,n.url,n.ref?.artifact_id,n.ref?.item_id,n.title,n.path,n.source,
    n.line && n.path+':'+n.line,n.selector,n.ref&&identity(n.ref),n.heading,n.subject].filter(Boolean).map(normalize));
  let ids=all.filter(i=>fields[i].includes(term));
  let fs=features.map((_,i)=>i).filter(i=>normalize(features[i].name)===term);
  let rs=regions.map((_,i)=>i).filter(i=>normalize(regions[i].name)===term);
  if (!exactOnly && !ids.length && !fs.length && !rs.length && !/^#\d+$/u.test(term)) {
    ids=all.filter(i=>fields[i].some(v=>v.includes(term)));
    fs=features.map((_,i)=>i).filter(i=>normalize(features[i].name).includes(term));
    rs=regions.map((_,i)=>i).filter(i=>normalize(regions[i].name).includes(term));
  }
  return {ids,fs,rs,count:ids.length+fs.length+rs.length};
}
function search(query='',kind) {
  const body=dialog('モデル・Issueを検索');
  const input=add(body,'input');
  input.type='search';
  input.placeholder='機能名・ID・ファイル・#番号';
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
    results.querySelector('button')?.focus();
  };
  show();
  input.focus();
}

// Draw only connections that fit between cards. The reference control
// exposes every underlying pair, including connections across a page.
function lines(board,pairs,{arrange,caption}={}) {
  const fan=!arrange;
  const canvas=svg(board,'svg',{class:'wires'});
  const arrow=svg(canvas,'marker',{id:'head',orient:'auto-start-reverse',markerWidth:6,markerHeight:6,refX:5,refY:3});
  svg(arrow,'path',{d:'M0 0L6 3L0 6Z',fill:'#6081ad'});
  const layer=svg(canvas,'g',{});
  redraw=()=>{
    layer.replaceChildren();
    const box=board.getBoundingClientRect();
    const style=getComputedStyle(board);
    arrange?.(style.gridTemplateColumns.split(' ').length);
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
      if (!fan && (across ? Math.abs(u-x)>parseFloat(style.columnGap)+1 : Math.abs(v-y)>parseFloat(style.rowGap)+1)) continue;
      if (fan && !across && !col) continue;
      const h=(x+u)/2, k=(y+v)/2;
      const d=across ? 'M'+x+' '+y+' C'+h+' '+y+' '+h+' '+v+' '+u+' '+v :
        'M'+x+' '+y+' C'+x+' '+k+' '+u+' '+k+' '+u+' '+v;
      const path=svg(layer,'path',{d,class:stop?'stop':neutral?'neutral':'edge'});
      if (forward && !stop && !neutral) path.setAttribute('marker-end','url(#head)');
      if (reverse && !stop && !neutral) path.setAttribute('marker-start','url(#head)');
      if (!fan) {
        shown+=list.length;
        const text=state.view!=='all' && list.length===1 ? list[0].why : String(list.length);
        const width=Number.isNaN(Number(text))?36:26;
        const names=[from,to].map(b=>b.querySelector('strong').textContent);
        const label=svg(layer,'g',{role:'button',tabindex:0,'aria-label':names.join(' と ')+' の参照 '+list.length+'件を確認'});
        svg(label,'rect',{x:h-width/2,y:k-11,width,height:22,rx:7});
        svg(label,'text',{x:h,y:k+4,'text-anchor':'middle'}).textContent=text;
        label.onclick=()=>showRefs(list);
        label.onkeydown=e=>{if (['Enter',' '].includes(e.key)) {e.preventDefault();showRefs(list);}};
      }
    }
    if (caption) caption(shown);
  };
  redraw();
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
  pager(tools,index,pages.length,page=>update({page}));
  return pages[index] || [];
}
function network(cards,scope) {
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
    const active=board.querySelector('.tile:focus');
    board.prepend(...items.map(item=>item.el));
    active?.focus({preventScroll:true});
  }
  for (const item of visible) {
    const {ids,label,open,index}=item;
    if (label) {
      const b=button(board,null,open,'tile paint'+index%8);
      b.dataset.node=item.key;
      const cap=add(b,'span',null,'cap');
      const emblem=svg(cap,'svg',{class:'emblem',viewBox:'0 0 44 44','aria-hidden':'true'});
      for (const y of [12,6,0]) {
        svg(emblem,'path',{fill:y?'var(--pigment)':'var(--shade)',opacity:y===6?.65:1,
          d:'M2 '+(y+14)+'l20 -10 20 10v4l-20 10 -20 -10Z'});
      }
      svg(emblem,'path',{fill:'white',d:'M9 14 22 7 35 14 22 21Z'});
      svg(emblem,'path',{fill:'var(--pigment)',d:'M15 14 22 10 29 14 22 18Z'});
      add(cap,'small','領域 '+String(index+1).padStart(2,'0'));
      icon(cap,'next');
      add(b,'strong',label);
      add(b,'small',ids.length+' モデル　'+ids.filter(i=>nodes[i].ref.kind==='specification').length+' 仕様');
      item.el=b;
    } else {
      const n=nodes[ids[0]];
      item.el=buttonTo(board,ids[0],item.outside?'範囲外 · '+regions[area(ids[0])].name:n.subject+' · '+n.state,
        item.outside?'tile external':'tile');
    }
    const marked=mark(item.el,ids);
    if (state.emphasis==='checks') {
      const missing=ids.filter(i=>!checked(i)).length;
      const unverified=ids.filter(noResult).length;
      add(item.el,'small','対応なし '+missing+' · 結果未確認 '+unverified,'proof');
    } else if (label && !marked) {
      const cross=connections.filter(e=>ids.includes(e.a)!==ids.includes(e.b));
      add(item.el,'small',cross.length?'境界をまたぐ参照 '+cross.length:'外部の参照記録なし','proof');
    }
  }
  if (!visible.length) add(map,'p','表示できるモデルがありません。WikiやIssueは下の種別から探せます。','blank');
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
  const tickets=byKind(relatedTo(scope),'issue');
  const issues=global?byKind(all,'issue'):tickets;
  const count=warnings(scope);
  const sub=[global?regions.length+' 領域':'',scope.length+' モデル',
    scope.filter(i=>nodes[i].ref.kind==='specification').length+' 仕様',issues.length+' Issue'].filter(Boolean).join('　/　');
  heading(title,sub,global?'領域の関係':feature?'機能内の関係':'領域内の関係','確認ポイント');
  let cards;
  if (global) {
    cards=regions.map((g,i)=>({ids:g.models,label:g.name,key:'r'+i,index:i,open:()=>region(i)}));
  } else cards=clusters(scope);
  if (!global && scope.length===1) {
    button(tools,'モデルと根拠へ',()=>pick(scope[0]),'link','flow');
    neighborhood(scope[0]);
  } else network(cards,scope);
  if (state.emphasis==='checks') checkSummary(scope);
  else attention(global?alerts:count,scope);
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
    pairs.push({from:base,to:b,stop:stopped,neutral:!edge.via,forward:edge.a===root,reverse:edge.b===root});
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
  if (showFlow) flowView(flows);
  else {
    toggle(tools,'直接のみ',!related,()=>update({related:false,via:0}));
    toggle(tools,'関連先まで',related,()=>update({related:true,via:0}));
    neighborhood(id);
    const list=warnings([id]);
    if (state.emphasis==='checks' && n.ref) checkSummary([id]);
    else if (list.length) {
      attention(list,[id]);
      button(side,'原典と識別子',()=>nodeDetails(id),'link',n.kind);
    } else metadata(side,id);
    if (flows.length && !state.hide) button(side,'条件の違いを見る',()=>update({flow:0,step:0}),'primary','flow');
  }
  ribbon(unique(links[id].map(l=>l.id)),id);
  button($('footer'),'原典と識別子',()=>nodeDetails(id),'link',n.kind);
}
function flowView(flows) {
  const active=flows[state.flow] || flows[0];
  for (const [i,flow] of flows.entries()) toggle(tools,flow.condition,flow===active,()=>update({flow:i,step:0}));
  const scene=add(map,'div',null,'scene');
  add(scene,'small','処理順　→　原典に基づく説明。実行結果は変わりません。');
  const stages=add(scene,'div',null,'stages');
  const code=add(side,'div',null,'code');
  function select(i) {
    state.step=i;
    for (const group of [stages,code]) for (const [j,b] of [...group.children].entries()) b.setAttribute('aria-pressed',String(i===j));
    const hash=new URLSearchParams(location.hash.slice(1));
    hash.set('step',i);
    history.replaceState(null,'','#'+hash);
  }
  for (const [i,step] of active.steps.entries()) {
    const pos='0'+(i+1);
    const b=button(stages,'',()=>select(i),'stage');
    add(b,'small',pos.slice(-2)+' · '+(step.line?'L'+step.line:'ファイル単位'));
    add(b,'strong',step.label);
    const c=button(code,'',()=>select(i));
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
  add(side,'h3','参照した箇所');
  for (const s of active.steps) source(side,s);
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
  if (category==='withdrawn') add(parent,'small','見送り・撤回済み。現在の方針には使いません。');
  if (category==='pending') add(parent,'small','判断や反映の状況を原典で確かめてください。');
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
  add(body,'p','記録した資料の差、版、判断の状態を表示します。全資料の自動監査は行いません。');
  for (const a of list) {
    const b=button(body,null,()=>{
      if (local) update(positionOf(a,local));
      else go({view:'all',...positionOf(a,alerts,'warnings')});
      focusNotice();
    },'entry');
    flag(b,a);
    add(b,'strong',alertTitle(a));
    add(b,'small',a.targets.map(i=>nodes[i].ref?regions[area(i)].name+' / '+nodes[i].subject:caption(i)).join(' · ') || '対象モデルとの対応は未確認');
  }
}
function changes() {
  const scope=selection();
  heading('モデルの版を比較',before.at.slice(0,16).replace('T',' ')+' UTC の保存記録　→　今回の入力','保存した版と現在','比較範囲');
  if (scope && !scope.ids.length) return;
  const old=new Map(before.models.filter(ref=>!scope || scope.keys.has(identity(ref))).map(ref=>[identity(ref),ref]));
  const rows=[];
  let unchanged=0;
  if (scope) add(side,'p','現在の対象 · '+data.focus);
  for (const id of scope?.ids || models) {
    const ref=nodes[id].ref, key=identity(ref), prev=old.get(key);
    old.delete(key);
    if (prev && prev.observed_revision && prev.observed_revision===ref.observed_revision) { unchanged++; continue; }
    const change=!prev?'今回のみ':!prev.observed_revision || !ref.observed_revision?'版不明':'版変更';
    rows.push({id,ref,prev,change});
  }
  for (const prev of old.values()) rows.push({prev,change:'今回の入力になし'});
  rows.sort((a,b)=>Number(a.change==='版不明')-Number(b.change==='版不明'));
  for (const label of ['今回のみ','版変更','今回の入力になし','版不明']) {
    const el=add(side,'div',null,'stat');
    add(el,'span',label);
    add(el,'strong',rows.filter(r=>r.change===label).length);
  }
  add(side,'small','同じ版 '+unchanged+' 件。識別子と版のみを比較します。対象範囲の変更でも差が出ます。');
  if (before.partial || gaps.length) add(side,'small','未確認の記録があります。片方の入力にないだけでは追加や削除を確定できません。','caution');
  source(side,before);
  const graph=add(map,'div',null,'scene delta');
  for (const {id,prev,change} of pages(rows,4)) {
    const pair=add(graph,'div',null,'pair');
    const from=add(pair,'div');
    add(from,'strong',prev?version(prev):'記録なし');
    if (prev) add(from,'small',identity(prev));
    add(pair,'small',change+' →');
    if (id!=null) buttonTo(pair,id);
    else add(pair,'strong','未収録');
  }
  if (!rows.length) add(graph,'p','記録した範囲に識別子・版の差はありません。');
}
function trend() {
  const {period,from,to}=timeline, len=period==='day'?10:7;
  const scope=selection();
  const events=scope?timeline.events.filter(e=>scope.feature?e.feature===scope.feature:
    scope.ticket!=null?e.targets.includes(scope.ticket):e.models.some(r=>scope.keys.has(identity(r)))):timeline.events;
  const start=(from || events[0]?.at)?.slice(0,len), end=(to || events.at(-1)?.at)?.slice(0,len);
  heading('機能別の開発記録',start && end?start+' 〜 '+end+'　UTC':'対象期間に記録がありません','機能ごとの記録数','選んだ期間の記録');
  if (scope && !scope.ids.length && scope.ticket==null && !scope.feature) return;
  if (scope) add(side,'p','対象 · '+data.focus);
  if (!events.length) {
    add(map,'p','対象期間の記録はありません。活動の有無は分かりません。','blank');
    return;
  }
  const dates=[], groups=unique(events.map(e=>e.feature));
  if (start) for (const d=new Date(start);d.toISOString().slice(0,len)<=end;) {
    dates.push(d.toISOString().slice(0,len));
    if (len===7) d.setUTCMonth(d.getUTCMonth()+1);
    else d.setUTCDate(d.getUTCDate()+1);
    if (dates.length===1000 && d.toISOString().slice(0,len)<=end) {
      add(map,'p','最初の1,000区間を表示中。期間を絞って再生成してください。','blank');
      break;
    }
  }
  const plot=add(map,'div',null,'plot');
  const table=add(plot,'table'), top=add(table,'tr');
  add(top,'th','機能');
  for (const date of dates) add(top,'th',date);
  const counts=new Map();
  for (const e of events) {
    const key=JSON.stringify([e.feature,e.at.slice(0,len)]);
    if (!counts.has(key)) counts.set(key,[]);
    counts.get(key).push(e);
  }
  const max=Math.max(1,...[...counts.values()].map(v=>v.length));
  for (const [i,name] of groups.entries()) {
    const row=add(table,'tr');
    add(row,'th',name || '機能名なし');
    for (const [j,date] of dates.entries()) {
      const items=counts.get(JSON.stringify([name,date]));
      const cell=add(row,'td');
      if (!items) cell.textContent='—';
      else {
        const b=toggle(cell,String(items.length),i===state.feature && j===state.bin,()=>update({feature:i,bin:j}));
        b.classList.add('heat'+Math.ceil(3*items.length/max));
        b.setAttribute('aria-label',(name || '機能名なし')+' '+date+' '+items.length+'件');
      }
    }
  }
  add(map,'p','— は記録なし（欠測）。活動がなかったとは限りません。','blank');
  const selected=dates[state.bin], feature=groups[state.feature];
  const rows=counts.get(JSON.stringify([feature,selected])) || [];
  if (!rows.length) add(side,'p','数字を選ぶと、その期間の記録と同じ版のモデルをたどれます。');
  else {
    add(side,'h3',feature || '機能名なし');
    add(side,'small',selected);
    for (const row of rows) {
      add(side,'small',row.at.slice(0,16).replace('T',' ')+' UTC');
      source(side,row);
      if (row.stopped) add(side,'small',row.stopped+'。この記録から現行モデルへの対応はたどりません。','caution');
      for (const ref of row.models) add(side,'small',ref.artifact_id+' · '+version(ref));
      for (const id of row.targets) buttonTo(side,id);
    }
  }
}

function render() {
  currentNotice=undefined;
  for (const id of ['map','actions','quick','controls','pager','inspector','ribbon','footer']) $(id).replaceChildren();
  redraw=()=>{};
  document.body.dataset.view=state.view;
  if (state.view==='node') nodeView();
  else if (state.view==='trend') trend();
  else if (state.view==='changes') changes();
  else overview();
  crumbs();
  const major=alerts.filter(actionable);
  if (major.length) {
    const label=state.view==='all' && !['checks','versions'].includes(state.emphasis)?'警告一覧':'全体の警告';
    button($('actions'),label+' '+major.length+'件',()=>alertDialog(major),'warning','warn').setAttribute('aria-haspopup','dialog');
  }
  if (state.hide || state.emphasis || state.view!=='all') button($('footer'),'全体に戻る',reset,'link','layers');
  if (before && state.view!=='changes') button($('footer'),'版の比較へ',()=>go({view:'changes'}),'link','clock');
  if (timeline && state.view!=='trend') button($('footer'),'推移へ',()=>go({view:'trend'}),'link','clock');
  add($('footer'),'small','登録した資料の範囲　·　'+(asOf || '基準日不明'));
  $('options').classList.toggle('active',!!(state.hide || state.emphasis));
  $('recent').disabled=!recent.length;
  if (state.view==='node' && state.flow!=null) $('map').querySelectorAll('.stage')[state.step||0]?.click();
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
  for (const id of recent) buttonTo(body,id,nodes[id].path);
};
$('dismiss').onclick=()=>$('dialog').close();
$('help').onclick=()=>{
  const body=dialog('図の読み方と調査範囲');
  add(body,'p',project+'　·　'+(repo?repo+' @ '+commit:'ローカルの入力。ファイルはパスで表示します。'));
  add(body,'p','領域はWikiまたはモデルIDでまとめています。機能は同じ版を記録した活動から選べます。複数の機能に含まれるモデルは全体で1件と数えます。');
  add(body,'p','矢印はモデル間の参照方向です。破線は対応、黄土色の点線は参照を止める箇所です。記録やファイルの共有から依存や採択を推定しません。');
  add(body,'p','確認ポイントは記録した資料の差や版、論点などに限ります。Issueの現況や稼働環境の動作は原典で確認してください。検査の定義は合格の証拠になりません。');
  for (const gap of gaps) add(body,'small',gap,'caution');
  for (const [k,name] of Object.entries(kinds)) button(body,name+'　'+byKind(all,k).length,()=>search('',k),'entry',k);
};
document.addEventListener('keydown',e=>{
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='k') { e.preventDefault(); search(); }
  else if (e.key==='Escape' && !$('dialog').open) back();
});
new ResizeObserver(()=>redraw()).observe(map);

function restore() {
  const query=new URLSearchParams(location.hash.slice(1));
  const view=query.get('view');
  const id=Number(query.get('id'));
  const group=view==='area'?regions[id]:view==='feature'?features[id]:null;
  if (!(view==='all' || view==='node' && nodes[id] || view==='trend' && timeline ||
      view==='changes' && before || group)) return false;
  const next={view,related:query.get('related')==='true',hide:query.get('hide')==='true'};
  if (group || view==='node') next.id=id;
  const filter=query.get('filter'), emphasis=query.get('emphasis');
  if (Object.hasOwn(kinds,filter)) next.filter=filter;
  if (['checks','warnings','versions'].includes(emphasis)) next.emphasis=emphasis;
  for (const k of ['alert','flow','step','page','via','feature','bin']) {
    if (/^\d{1,7}$/u.test(query.get(k))) next[k]=Number(query.get(k));
  }
  go(next,false);
  return true;
}
function selection() {
  if (!data.focus) return;
  // A former feature still owns its name even if it has no current models.
  const names=timeline?.focusFeatures || [];
  const {ids,rs,fs,count:current}=find(data.focus,names.length>0);
  if (names.length===1 && !current) return {ids:[],feature:names[0]};
  const count=current+names.filter(name=>!fs.some(i=>features[i].name===name)).length;
  const id=ids[0], feature=features[fs[0]];
  const items=count!==1?[]:regions[rs[0]]?.models || feature?.models ||
    (nodes[id].ref?[id]:unique(links[id].filter(l=>nodes[l.id].ref && !l.edge.stop).map(l=>l.id)));
  const ticket=nodes[id]?.alias && count===1?id:null;
  if (!items.length && !(timeline && ticket!=null)) {
    add(side,'p','対象を一意に照合できません。正確なIDか機能名を指定してください。','caution');
  }
  return {ids:items,keys:new Set(items.map(i=>identity(nodes[i].ref))),feature:count===1 && feature?.name,ticket};
}
function start() {
  if (restore()) return;
  const {focus,related,hide,emphasis,scenario}=data;
  const common={related,hide,emphasis};
  if (timeline || before) return go({view:timeline?'trend':'changes',...common});
  if (focus) {
    const {ids,fs,rs,count}=find(focus);
    if (count===1) {
      if (rs.length) return go({view:'area',id:rs[0],...common});
      if (fs.length) return go({view:'feature',id:fs[0],...common});
      const id=ids[0], flow=scenariosFor(id).findIndex(f=>f.condition===scenario);
      go({view:'node',id,flow:flow<0?undefined:flow,...common});
      if (scenario && flow<0) add(side,'p','指定した条件の記録がありません。','caution');
      return;
    }
  }
  go({view:'all',...common});
  if (focus) search(focus);
}
start();
