import { relative, posix, sep } from 'node:path';
import { keyOf } from './decision-input.mjs';
import { language, checkGap } from './language.mjs';
import { graph } from './decision-graph.mjs';
import { destination, guideEntries } from './wiki-guide.mjs';
import { asset, checks, kinds, label, page, place, relations, states, version } from './report.mjs';
import { parseId, requireValue } from './sources.mjs';

// Keep the report portable. Use only an explicitly supplied, pinned source,
// never a remote URL from the checkout or a guess based on the project name.
export function wikiMap(index, data, markdown, options, scopes) {
  const {roots,rows} = data;
  const {state} = graph(data);
  const {focus,source,related,guide,emphasis,scenario,timeline,before,locale=language()} = options;
  const {ui} = locale;
  const [repo,commit] = source?.split('@') ?? [];
  if (source != null) requireValue(/^[\w-]+\/[\w-][\w.-]*@[a-f0-9]{40}$/iu.test(source),'Expected --source owner/repo@full-sha');
  const nodes = [], edges = [], ids = new Map(), files = new Map(), names = new Map();
  const gaps = new Set(index.gaps);
  if (!index.wiki) gaps.add(ui('開発Wikiは未作成'));
  if (!index.models.length) gaps.add(ui('表示できるモデルがありません'));
  function pathFor(ns, path) {
    return posix.join(relative(process.cwd(),roots.get(ns)).split(sep).join('/'),path);
  }
  function add(key,node) {
    const id = JSON.stringify(key);
    if (!ids.has(id)) {
      ids.set(id,nodes.length);
      nodes.push(node);
    }
    return ids.get(id);
  }
  function link(a,b,why,extra) {
    edges.push({a,b,why,...extra});
  }
  function register(map,key,id) {
    if (!map.has(key)) map.set(key,new Set());
    map.get(key).add(id);
  }
  function ticket(value) {
    const url = value.replace(/^github:([\w.-]+\/[\w.-]+)#(\d+)$/u,'https://github.com/$1/issues/$2');
    const match = /^https:\/\/github\.com\/([\w-]+\/[\w-][\w.-]*)\/(issues|pull)\/([1-9]\d*)(?:[?#].*)?$/iu.exec(url);
    if (!match) return;
    const [,owner,type,num] = match;
    const kind = type.toLowerCase()==='issues' ? 'issue' : 'pr';
    return add([kind,owner.toLowerCase(),num],{kind,label:kind==='issue'?'GitHub Issue':'PR',
      title:owner+' #'+num,alias:'#'+num,url:`https://github.com/${owner}/${type}/${num}`,gaps:[]});
  }
  const model = new Map(), bindings = new Map(), testFiles = new Map();
  for (const m of index.models) {
    const {ref:r,source:s} = m;
    const path = pathFor(r.namespace,s.path);
    const {domain,subject} = parseId(r.artifact_id);
    const retired=['superseded','deprecated','rejected','retired'].includes(m.status);
    const inactive=retired || state(rows.get(keyOf(r)))==='inactive';
    const id = add(['model',keyOf(r)],{kind:'model',label:label(kinds,r.kind,ui),ref:r,title:m.title,domain,subject,inactive,
      path,line:s.line,source:place({...s,path}),state:inactive && !retired?ui('現行の適用外'):label(states,m.status,ui),version:version(r.observed_revision,ui),
      gaps:[...(m.index ? m.gaps : m.gaps.map(g=>checkGap(g,ui))),...(m.unresolved ?? []).map(x=>ui('参照先不明　{0}',x.label))]});
    model.set(keyOf(r),id);
    register(names,r.artifact_id,id);
    if (r.item_id) register(names,r.artifact_id+' / '+r.item_id,id);
    // A link to a shared registry file does not identify a JSON item.
    if (!s.pointer) register(files,path,id);
    for (const x of m.locations) {
      const file = pathFor(x.namespace,x.path);
      register(bindings,id,file);
      const impl = add(['impl',x.namespace,x.path,x.symbol],{kind:'impl',label:ui('実装・定義'),
        title:x.symbol || posix.basename(file),path:file,namespace:x.namespace});
      link(id,impl,ui('実装の対応'));
      register(files,file,id);
    }
    for (const c of m.checks) {
      const file = pathFor(c.namespace,c.path);
      const test = add(['test',c.namespace,c.path,c.line,c.selector,c.target],{kind:'test',label:ui('テスト'),
        title:posix.basename(file)+':'+c.line,path:file,line:c.line,namespace:c.namespace,selector:c.selector,target:c.target});
      const current = c.observed_revision && c.observed_revision===r.observed_revision;
      link(id,test,ui('検査')+' · '+version(c.observed_revision,ui)+' · '+(c.status==='unverified'?ui('結果未確認'):label(checks,c.status,ui)),
        {stop:!current,check:c.status,record:c.evidence_path && pathFor(c.namespace,c.evidence_path)});
      if (current) {
        register(files,file,id);
        register(testFiles,id,file);
      }
    }
    // A bare number is local only when the caller supplied its repository.
    for (const [match,num] of (m.note ?? '').matchAll(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+\b|\bIssue #(\d+)\b/gu)) {
      if (num && !repo) { gaps.add(ui('モデル注記の番号だけのGitHub Issueはリポジトリ未指定のため省略')); continue; }
      const target = ticket(num ? 'github:'+repo+'#'+num : match);
      if (target != null) link(id,target,ui('モデル注記'),{stop:true});
    }
  }
  const inputs = new Set();
  for (const {project,sources} of scopes) for (const [role,path] of sources) {
    if (role==='inputs' || role==='tests') inputs.add(pathFor(project.namespace,path));
  }
  const {areas,alerts,lines,scenarios} = guideEntries(markdown,guide,
    {wiki:index.wiki,nodes,names,ticket,gaps,bindings,checks:testFiles,inputs,ui});
  if (options.format==='json') {
    const warnings = alerts.map(({targets,evidence,...alert})=>({...alert,models:targets.map(id=>nodes[id].ref),
      evidence:evidence.map(({id,...ref})=>ref)}));
    return {...index,warnings};
  }
  const regions = new Map();
  function alert(category,title,targets,evidence=[],at={}) {
    alerts.push({category,title,targets,evidence,...at});
  }
  for (const id of model.values()) {
    const n = nodes[id];
    register(regions,areas.get(n.domain+'__') || n.domain,id);
    if (n.inactive) alert('history',n.state+' · '+n.title,[id]);
  }
  for (const m of index.models) for (const edge of m.links) {
    const current = edge.observed_revision && edge.observed_revision===edge.to.observed_revision;
    const a = model.get(keyOf(m.ref)), b = model.get(keyOf(edge.to));
    const mismatch = edge.observed_revision && edge.to.observed_revision;
    const why = label(relations,edge.via,ui)+(current?'':mismatch?
      ui('（参照時 {0}・版違い）',version(edge.observed_revision,ui)):ui('（版不明）'));
    link(a,b,why,{stop:!current || edge.via==='supersedes',via:edge.via,revision:current?'current':mismatch?'stale':'unknown'});
    if (!current && edge.via!=='supersedes') alert(mismatch?'version':'unknown',why,[a,b]);
  }
  const features = new Map(), stops = new Map();
  const history=[...timeline.opening,...timeline.events];
  const topics=new Map(), last=new Map();
  for (const row of history) if (row.topic) {
    const t=row.topic;
    t.stage = t.reflection==='recorded'?ui('正本に反映'):t.reflection==='pending'?ui('採択・反映待ち'):
      t.state==='decided' ? (t.kind==='investigation'?ui('調査済み'):t.outcome==='accept-risk'?ui('リスク受容'):t.outcome==='decline'?ui('見送り'):ui('採択')):
      ({new:t.kind==='investigation'?ui('要調査'):ui('未決'),investigating:ui('調査中'),waiting:t.kind==='investigation'?ui('事実の確認待ち'):ui('判断待ち'),
        reopened:ui('再検討'),deferred:ui('保留'),withdrawn:ui('取り下げ')})[t.state];
    last.set(t.topic_id,t);
  }
  for (const w of index.work) {
    const tickets = new Set();
    for (const value of w.tickets ?? []) {
      const id = ticket(value);
      if (id == null) gaps.add(ui('形式を確認できないチケットは省略'));
      else tickets.add(id);
    }
    if (w.topic) {
      const {topic_id,kind,state,reflection} = w.topic;
      const t=last.get(topic_id);
      if (state!=='decided' || kind==='investigation' || w.outcome!=='adopt' || reflection!=='recorded') stops.set(w.path,t.stage);
      const id = add(['topic',topic_id],{kind:'topic',label:ui('論点'),topic_id,
        title:t.question || topic_id,state:t.stage,path:w.path,gaps:[]});
      topics.set(topic_id,id);
      register(files,w.path,id);
      for (const target of tickets) link(id,target,ui('論点から参照'),{record:w.path,shared:true,stop:true});
      tickets.add(id);
    }
    // A single issue can cover unrelated decisions. Only stop the cited
    // observation, unless the warning names the ticket without a model.
    const disputed = alerts.some(a=>a.category==='conflict' && a.evidence.some(s=>tickets.has(s.id)) &&
      (!a.targets.length || w.models.some(m=>m.match==='same_revision' && a.targets.includes(model.get(keyOf(m.ref))))));
    if (disputed && !stops.has(w.path)) stops.set(w.path,ui('資料の差'));
    for (const {ref,match} of w.models) {
      if (match !== 'same_revision') {
        const why = match==='unknown'?ui('版の対応不明'):ui('版違い');
        const gap = why+'　'+ref.namespace+' / '+ref.artifact_id+(ref.item_id?' / '+ref.item_id:'')+' · '+version(ref.observed_revision,ui)+'　'+w.path;
        for (const t of tickets) nodes[t].gaps.push(gap);
        const id = model.get(keyOf(ref));
        if (id != null) nodes[id].gaps.push(gap);
        alert(match==='unknown'?'unknown':'version',why+' · '+(w.feature || ref.artifact_id),
          [...tickets,...(id!=null?[id]:[])],[{label:ref.artifact_id+' · '+version(ref.observed_revision,ui),path:w.path}]);
        continue;
      }
      const id = model.get(keyOf(ref));
      const stopped = stops.has(w.path);
      if (!stopped) register(files,w.path,id);
      if (w.feature && !stopped && !nodes[id].inactive) register(features,w.feature,id);
      for (const t of tickets) link(t,id,(disputed?ui('要確認')+' · ':'')+ui('同じ記録')+' · '+(w.feature || w.id),
        {record:w.path,shared:true,stop:stopped});
    }
  }

  // Index only explicit identifiers and inline destinations in the guide.
  // Never follow links on disk, or copy Wiki prose, actors or raw events.
  let heading = ui('開発Wiki');
  for (const [i,line] of lines) {
    const h = /^#{1,6}\s+(.+)/u.exec(line);
    if (h) heading=h[1];
    const found = new Map(), shared = new Set();
    for (const [,text] of line.matchAll(/`([^`]+)`/gu)) {
      const matches = names.get(text);
      if (matches?.size===1) found.set([...matches][0],ui('WikiにIDを記載'));
      else if (matches) gaps.add(ui('WikiのIDが複数の項目に一致')+' · '+text+' · L'+(i+1));
    }
    for (const [,url] of line.replace(/`[^`]*`/gu,'').matchAll(/\]\(([^)\s]+)\)/gu)) {
      const t = ticket(url);
      if (t != null) { found.set(t,ui('Wikiからのリンク')); shared.delete(t); continue; }
      const file = destination(url)?.path;
      for (const id of files.get(file) ?? []) if (!found.has(id)) {
        found.set(id,ui('Wikiと共通の参照先')+' · '+file);
        shared.add(id);
      }
    }
    if (!found.size) continue;
    const caption = s => s.replace(/\[([^\]]+)\]\([^)]+\)/gu,'$1').replace(/https?:\/\/\S+/gu,'…');
    const title = line.startsWith('|') && line.split('|')[1].trim() || heading;
    const id = add(['wiki',i],{kind:'wiki',label:'Wiki',title:caption(title),
      path:index.wiki,line:i+1,heading:caption(heading)});
    for (const [target,why] of found) link(id,target,why,{shared:shared.has(target)});
  }
  for (const edge of edges) {
    const {a,b,check} = edge;
    if (check && edge.stop) alert('version',ui('テストの版を確認'),[a,b]);
    if (nodes[a].inactive || nodes[b].inactive) edge.stop=true;
    if (check==='failed' && !edge.stop) alert('failed',ui('テスト失敗')+' · '+nodes[b].title,[a,b]);
  }
  for (const row of history) {
    row.topicNode=topics.get(row.topic_id);
    const {models,tickets} = row;
    row.stopped ??= stops.get(row.path);
    const exact=models.map(ref=>model.get(keyOf(ref))).filter((id,i)=>id!=null && !nodes[id].inactive &&
      nodes[id].ref.observed_revision===models[i].observed_revision);
    const cited=(tickets ?? []).map(ticket).filter(id=>id!=null);
    row.targets=[...new Set(row.stopped?cited:[...exact,...cited])];
    // Earlier sources are available for side-by-side reading only. Do not
    // promote them to current dependencies or raise warnings on superseded data.
    if (row.topic && nodes[row.topicNode].path!==row.path) {
      for (const target of new Set([...exact,...cited])) link(row.topicNode,target,
        version(row.topic.revision,ui)+' · '+row.topic.stage,{record:row.path,shared:true,stop:true,historical:true});
    }
    delete row.tickets;
  }
  const groups = map => [...map].map(([name,members])=>({name,models:[...members]}));
  return page(ui('モデルと開発記録'),asset('wiki-map.html'),asset('wiki-map.css') + asset('wiki-history.css'),
    asset('wiki-map.js') + asset('wiki-topics.js') + asset('wiki-history.js'),
    {project:index.project,asOf:index.as_of,repo,commit,nodes,edges,gaps:[...gaps],focus,related,
      features:groups(features),regions:groups(regions),alerts,scenarios,timeline,before,scenario,emphasis,
      hide:options['hide-implementation']},locale);
}
