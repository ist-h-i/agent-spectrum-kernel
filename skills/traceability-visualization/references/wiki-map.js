const $ = id => document.getElementById(id);
const {project,asOf,repo,commit,nodes,edges,gaps,features,focus:initial,related:expanded} = JSON.parse($('data').textContent);
const groups = {model:'モデル',wiki:'Wikiの行',issue:'Issue',pr:'PR',topic:'内部論点',impl:'実装・定義',test:'テスト'};
const all = nodes.map((_,i)=>i);
const links = nodes.map(()=>[]);
for (const edge of edges) {
  links[edge.a].push({id:edge.b,edge});
  links[edge.b].push({id:edge.a,edge});
}
function append(parent,tag,text,cls) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  parent.append(el);
  return el;
}
function source(parent,path,line,url,title) {
  const el = append(parent,url || repo && path ? 'a':'small',title || path+(line?':'+line:''));
  if (el.tagName==='A') {
    const anchor = line ? (path?.endsWith('.md')?'?plain=1':'')+'#L'+line:'';
    el.href = url || `https://github.com/${repo}/blob/${commit}/${path.split('/').map(encodeURIComponent).join('/')}${anchor}`;
    el.rel = 'noopener noreferrer';
    el.target = '_blank';
  }
}
const identity = n => n.ref && [n.ref.namespace,n.ref.artifact_id,n.ref.item_id].filter(Boolean).join(' / ');
const detail = n => [n.version,n.state,n.heading,n.selector,n.target].filter(Boolean).join(' · ');
function caption(n) {
  if (n.kind!=='impl') return n.title;
  const peers = nodes.filter(x=>x!==n && x.kind==='impl' && x.title===n.title);
  if (!peers.length) return n.title;
  const parts = n.path.split('/');
  let name = parts.pop();
  while (parts.length && peers.some(x=>x.path===name || x.path.endsWith('/'+name))) name = parts.pop()+'/'+name;
  return n.path.endsWith('/'+n.title) || n.path===n.title ? name : name+' · '+n.title;
}
const lane = id => ({model:'models',test:'proof',impl:'proof'})[nodes[id].kind] || 'context';
const normal = s => s.normalize('NFKC').trim().toLowerCase();
function search(value) {
  const term = normal(value);
  const fields = nodes.map(n=>[n.alias,n.url,n.ref?.artifact_id,n.ref?.item_id,n.title,n.path,n.source,
    n.line && n.path+':'+n.line,n.selector,identity(n),n.heading].filter(Boolean).map(normal));
  const exact = all.filter(i=>fields[i].includes(term));
  if (exact.length || /^#\d+$/u.test(term)) return exact;
  const matches = new Set(features.filter(f=>normal(f.name).includes(term)).flatMap(f=>f.models));
  return all.filter(i=>matches.has(i) || fields[i].some(x=>x.includes(term)));
}

// Follow at most one intermediate model. Preserve direct evidence, including
// several distinct records for one pair. Shared files never bridge models.
function routes(root) {
  const paths = new Map();
  for (const {id,edge} of links[root]) {
    if (id===root) continue;
    if (!paths.has(id)) paths.set(id,{direct:[]});
    const direct = paths.get(id).direct;
    if (!edge.stop && direct[0]?.stop) direct.unshift(edge);
    else direct.push(edge);
  }
  for (const [via,p] of [...paths]) {
    if (nodes[via].kind!=='model' || p.direct[0].stop) continue;
    for (const {id,edge} of links[via]) {
      if (id===root || edge.stop || paths.has(id)) continue;
      paths.set(id,{via,direct:[edge]});
    }
  }
  return paths;
}
// Keep a stable, bounded neighborhood and give each kind a place before
// filling a lane with repeated files. All destinations remain available as text.
function frame(root,paths) {
  const seen = new Set(), chosen = [root];
  const priority = [], rest = [];
  for (const id of paths.keys()) {
    const key = nodes[id].ref?.kind || nodes[id].kind;
    (!seen.has(key) ? priority:rest).push(id);
    seen.add(key);
  }
  for (const id of priority.concat(rest)) {
    const {via} = paths.get(id);
    if (via!=null && !chosen.includes(via)) continue;
    if (chosen.filter(x=>lane(x)===lane(id)).length<5) chosen.push(id);
  }
  const column = chosen.filter(id=>lane(id)===lane(root));
  return chosen.slice(1).toSpliced(chosen.indexOf(column[Math.floor(column.length/2)]),0,root);
}
function draw() {
  const canvas = $('lines'), box = canvas.getBoundingClientRect();
  canvas.replaceChildren();
  function svg(parent,tag,attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const key in attrs) el.setAttribute(key,attrs[key]);
    parent.append(el);
    return el;
  }
  const marker = svg(canvas,'marker',{id:'arrow',orient:'auto',markerWidth:6,markerHeight:6,refX:5,refY:3});
  svg(marker,'path',{d:'M0 0L6 3L0 6Z'});
  for (const {a,b,shared,stop} of visible) {
    const x = $('n'+a)?.getBoundingClientRect(), y = $('n'+b)?.getBoundingClientRect();
    if (!x || !y) continue;
    const same = lane(a)===lane(b);
    const dir = same ? (lane(a)==='context' ? -1:1) : x.left<y.left ? 1:-1;
    const start = (dir===1?x.right:x.left)-box.left, end = ((same?dir:-dir)===1?y.right:y.left)-box.left;
    const top = x.top+x.height/2-box.top, bottom = y.top+y.height/2-box.top;
    const bend = same ? dir*28:(end-start)*.54;
    const path = svg(canvas,'path',{d:`M${start} ${top} C${start+bend} ${top} ${end+(same?bend:-bend)} ${bottom} ${end} ${bottom}`,
      class:stop?'stop':shared?'shared':''});
    if (nodes[a].ref && nodes[b].ref) path.setAttribute('marker-end','url(#arrow)');
  }
}
const stack = [];
let state, visible = [];
function show(next,remember=true) {
  if (remember && state) stack.push(state);
  state = next;
  const {root,layout,query,choices,related=expanded} = next;
  $('functions').open = false;
  $('back').disabled = !stack.length;
  $('query').value = query || '';
  $('view').hidden = root==null;
  $('choices').hidden = root!=null;
  $('choices').replaceChildren();
  function pick(id,stay=false) {
    show({root:id,layout:stay ? state.layout:null,seed:stay ? state.seed:id,related});
    $('n'+id).focus();
  }
  function row(parent,id,info) {
    const n = nodes[id], item = append(parent,'div',null,'item');
    const button = append(item,'button');
    const label = [n.label,n.version,info].filter(Boolean).join(' · ');
    append(button,'span',label);
    append(button,'b',caption(n));
    if (n.path) button.setAttribute('aria-label',[label,caption(n),identity(n) || n.path,n.line].filter(Boolean).join(' '));
    button.onclick = ()=>pick(id);
    if (identity(n)) append(item,'small',identity(n));
    if (n.path || n.url) source(item,n.path,n.line,n.url,n.url ? 'GitHubで開く ↗':n.source);
    return item;
  }
  if (root==null) {
    $('message').textContent = choices.length ? (next.category || '検索結果')+'　'+choices.length+'件から起点を選んでください。'
      : '一致する項目がありません。別の語か、上の種別から探してください。';
    for (const id of choices) row($('choices'),id,nodes[id].state || nodes[id].selector);
    $('choices').scrollTop = 0;
    return;
  }

  const paths = routes(root);
  state.layout = layout || frame(root,paths);
  if (!layout) state.seed = root;
  $('center').hidden = root===state.seed;
  $('direct').setAttribute('aria-pressed',String(!related));
  $('related').setAttribute('aria-pressed',String(!!related));
  if (!related) for (const [id,p] of paths) if (p.via!=null) paths.delete(id);
  const shown = id=>state.layout.includes(id);
  visible = [];
  let outside = 0;
  $('paths').replaceChildren();
  for (const [id,{via,direct}] of paths) {
    const omitted = !shown(id) || via!=null && !shown(via);
    if (omitted) outside++;
    else visible.push(direct[0]);
    const item = row($('paths'),id,(via==null?'直接':'関連')+(omitted?' · 図の外':''));
    if (via!=null) append(item,'small','経由　'+nodes[via].title+'（'+paths.get(via).direct[0].why+'）');
    for (const edge of direct) {
      const direction = nodes[edge.a].ref && nodes[edge.b].ref ? (id===edge.b ? '参照先 · ':'参照元 · '):'';
      append(item,'small',direction+edge.why+(edge.stop?' · ここまで':''),edge.stop?'warn':'');
      if (edge.record) source(item,edge.record);
    }
    if (nodes[id].selector) append(item,'small',detail(nodes[id]));
  }
  if (!paths.size) append($('paths'),'p','記録に対応する確認先がありません。','item');
  const count = '確認先 '+paths.size+'件'+(outside?'（図の外 '+outside+'件）':'');
  $('total').textContent = count+' ↓';
  const n = nodes[root];
  $('message').textContent = (next.sample?'全体から仕様の一例を表示中。':'')+'起点　'+caption(n)+'　·　'+count;
  const summary = $('summary');
  summary.replaceChildren();
  append(summary,'b','起点　'+n.label);
  append(summary,'h2',caption(n)).id = 'origin';
  if (detail(n)) append(summary,'small',detail(n));
  if (n.ref) append(summary,'small',identity(n));
  if (n.path || n.url) source(summary,n.path,n.line,n.url,n.url?'GitHubで開く ↗':n.source);
  for (const gap of n.gaps || []) append(summary,'p',gap,'warn');
  $('summary').parentElement.scrollTop = 0;
  for (const col of ['context','models','proof']) $(col).replaceChildren();
  for (const id of state.layout) {
    const item = nodes[id], name = id===root?'origin':paths.has(id)?'active':'';
    const button = append($(lane(id)),'button',null,name);
    button.id = 'n'+id;
    button.title = [item.title,identity(item) || item.path].filter(Boolean).join('\n');
    append(button,'small',(id===root?'起点 · ':'')+item.label+(item.kind==='wiki'?' · L'+item.line:''));
    const owner = item.alias && item.title.split(' ')[0];
    const ticket = owner && (owner===repo ? item.alias : item.alias+' · '+owner);
    append(button,'b',ticket || caption(item));
    button.setAttribute('aria-label',[id===root?'起点':paths.has(id)?'確認先':'範囲外',item.label,item.title,
      identity(item) || item.path,item.line].filter(Boolean).join(' '));
    button.onclick = ()=>pick(id,true);
  }
  for (const col of ['context','models','proof']) if (!$(col).children.length) append($(col),'small','表示中の対応なし');
  draw();
  if (!layout) center();
}
function center() {
  const v = $('viewport'), button = $('n'+state.root);
  if (button) v.scrollLeft = button.offsetLeft+(button.offsetWidth-v.clientWidth)/2;
}
function select(query) {
  const choices = search(query);
  show(choices.length===1 ? {root:choices[0],query}:{choices,query});
}
function start() {
  const examples = all.filter(i=>nodes[i].ref?.kind==='specification');
  const variety = i=>new Set(links[i].map(l=>nodes[l.id].kind).filter(k=>['issue','impl','test','wiki'].includes(k))).size;
  const root = examples.sort((a,b)=>variety(b)-variety(a))[0] ?? all[0];
  show({root,sample:examples.length>0,choices:[]});
}
$('project').textContent = project;
$('revision').textContent = [asOf,repo && repo+' · '+commit.slice(0,8)].filter(Boolean).join('　');
for (const [kind,name] of Object.entries(groups)) {
  const choices = all.filter(id=>nodes[id].kind===kind);
  if (!choices.length && ['pr','topic'].includes(kind)) continue;
  const button = append($('overview'),'button',name);
  append(button,'strong',choices.length);
  button.onclick = ()=>show({choices,category:name});
  button.disabled = !choices.length;
}
if (features.length) {
  $('functions').hidden = false;
  $('featureCount').textContent = '記録された機能から探す（'+features.length+'件）';
  for (const {name,models} of features) {
    const kinds = new Set(models.flatMap(id=>links[id].map(l=>l.id)));
    const counts = ['wiki','issue','impl','test'].map(k=>groups[k]+' '+[...kinds].filter(id=>nodes[id].kind===k).length);
    const button = append($('features'),'button',name);
    append(button,'small',['モデル '+models.length,...counts].join(' · '));
    button.onclick = ()=>show(models.length===1 ? {root:models[0]}:{choices:models,category:name});
  }
}
if (gaps.length) $('limitations').textContent += '（未確認 '+gaps.length+'件）';
for (const gap of gaps) append($('notes'),'p',gap,'warn');
$('query').form.onsubmit = e=>{e.preventDefault();select($('query').value)};
$('back').onclick = ()=>{
  show(stack.pop(),false);
  if (state.root!=null) {
    center();
    $('n'+state.root).focus();
  }
};
$('reset').onclick = start;
$('center').onclick = ()=>show({...state,layout:null});
$('direct').onclick = ()=>show({...state,related:false},false);
$('related').onclick = ()=>show({...state,related:true},false);
new ResizeObserver(draw).observe($('map'));
new ResizeObserver(center).observe($('viewport'));
if (initial) select(initial);
else start();
