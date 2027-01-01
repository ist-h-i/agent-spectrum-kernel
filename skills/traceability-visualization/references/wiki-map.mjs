import { relative, posix, sep } from 'node:path';
import { keyOf } from './decision-input.mjs';
import { asset, checks, kinds, label, page, place, relations, states, version } from './report.mjs';
import { requireValue } from './sources.mjs';

// Keep the report portable. Use only an explicitly supplied, pinned source,
// never a remote URL from the checkout or a guess based on the project name.
export function wikiMap(index, roots, markdown, {focus,source,related}) {
  const [repo,commit] = source?.split('@') ?? [];
  if (source != null) requireValue(/^[\w-]+\/[\w-][\w.-]*@[a-f0-9]{40}$/iu.test(source),'Expected --source owner/repo@full-sha');
  const nodes = [], edges = [], ids = new Map(), files = new Map(), names = new Map();
  const gaps = new Set(index.gaps);
  if (!index.wiki) gaps.add('開発Wikiは未作成');
  if (!index.models.length) gaps.add('表示できるモデルがありません');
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
    return add([kind,owner.toLowerCase(),num],{kind,label:kind==='issue'?'Issue':'PR',
      title:owner+' #'+num,alias:'#'+num,url:`https://github.com/${owner}/${type}/${num}`,gaps:[]});
  }
  const model = new Map();
  for (const m of index.models) {
    const {ref:r,source:s} = m;
    const path = pathFor(r.namespace,s.path);
    const id = add(['model',keyOf(r)],{kind:'model',label:label(kinds,r.kind),ref:r,title:m.title,
      path,line:s.line,source:place({...s,path}),state:label(states,m.status),version:version(r.observed_revision),
      gaps:[...m.gaps,...(m.unresolved ?? []).map(x=>'参照先不明　'+x.label)]});
    model.set(keyOf(r),id);
    register(names,r.artifact_id,id);
    if (r.item_id) register(names,r.artifact_id+' / '+r.item_id,id);
    // A link to a shared registry file does not identify a JSON item.
    if (!s.pointer) register(files,path,id);
    for (const x of m.locations) {
      const file = pathFor(x.namespace,x.path);
      const impl = add(['impl',x.namespace,x.path,x.symbol],{kind:'impl',label:'実装・定義',
        title:x.symbol || posix.basename(file),path:file,namespace:x.namespace});
      link(id,impl,'実装の対応');
      register(files,file,id);
    }
    for (const c of m.checks) {
      const file = pathFor(c.namespace,c.path);
      const test = add(['test',c.namespace,c.path,c.line,c.selector,c.target],{kind:'test',label:'テスト',
        title:posix.basename(file)+':'+c.line,path:file,line:c.line,namespace:c.namespace,selector:c.selector,target:c.target});
      const current = c.observed_revision && c.observed_revision===r.observed_revision;
      link(id,test,'検査 · '+version(c.observed_revision)+' · '+label(checks,c.status),
        {stop:!current,record:c.evidence_path && pathFor(c.namespace,c.evidence_path)});
      if (current) register(files,file,id);
    }
    // A bare number is local only when the caller supplied its repository.
    for (const [match,num] of (m.note ?? '').matchAll(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+\b|\bIssue #(\d+)\b/gu)) {
      if (num && !repo) { gaps.add('モデル注記の番号だけのIssueはリポジトリ未指定のため省略'); continue; }
      const target = ticket(num ? 'github:'+repo+'#'+num : match);
      if (target != null) link(id,target,'モデル注記',{stop:true});
    }
  }
  for (const m of index.models) for (const edge of m.links) {
    const current = edge.observed_revision && edge.observed_revision===edge.to.observed_revision;
    link(model.get(keyOf(m.ref)),model.get(keyOf(edge.to)),
      label(relations,edge.via)+(current?'':edge.observed_revision && edge.to.observed_revision?'（参照時 '+version(edge.observed_revision)+'・版違い）':'（版不明）'),
      {stop:!current});
  }
  const features = new Map();
  for (const w of index.work) {
    const tickets = new Set();
    for (const value of w.tickets ?? []) {
      const id = ticket(value);
      if (id == null) gaps.add('形式を確認できないチケットは省略');
      else tickets.add(id);
    }
    if (w.topic) tickets.add(add(['topic',w.path],{kind:'topic',label:'内部論点',
      title:w.topic.topic_id,state:w.topic.state,path:w.path,gaps:[]}));
    for (const {ref,match} of w.models) {
      if (match !== 'same_revision') {
        const why = match==='unknown'?'版の対応不明':'版違い';
        const gap = why+'　'+ref.namespace+' / '+ref.artifact_id+(ref.item_id?' / '+ref.item_id:'')+' · '+version(ref.observed_revision)+'　'+w.path;
        for (const t of tickets) nodes[t].gaps.push(gap);
        const id = model.get(keyOf(ref));
        if (id != null) nodes[id].gaps.push(gap);
        continue;
      }
      const id = model.get(keyOf(ref));
      register(files,w.path,id);
      if (w.feature) register(features,w.feature,id);
      for (const t of tickets) link(t,id,'同じ記録 · '+(w.feature || w.id),{record:w.path,shared:true});
    }
  }

  // Index only explicit identifiers and inline destinations in the guide.
  // Never follow links on disk, or copy Wiki prose, actors or raw events.
  let heading = '開発Wiki', fence;
  for (const [i,line] of markdown.split(/\r?\n/u).entries()) {
    const marker = /^\s*(`{3,}|~{3,})/u.exec(line)?.[1];
    if (marker && !fence) { fence=marker; continue; }
    if (fence) { if (marker?.startsWith(fence)) fence=undefined; continue; }
    const h = /^#{1,6}\s+(.+)/u.exec(line);
    if (h) heading=h[1];
    const found = new Map();
    for (const [,text] of line.matchAll(/`([^`]+)`/gu)) {
      const matches = names.get(text);
      if (matches?.size===1) found.set([...matches][0],'WikiにIDを記載');
      else if (matches) gaps.add('WikiのIDが複数の項目に一致 · '+text+' · L'+(i+1));
    }
    for (const [,url] of line.replace(/`[^`]*`/gu,'').matchAll(/\]\(([^)\s]+)\)/gu)) {
      const t = ticket(url);
      if (t != null) { found.set(t,'Wikiからのリンク'); continue; }
      if (/^(?:[a-z]+:|[/#])/iu.test(url)) continue;
      const file = posix.join('.ask',url.split('#')[0]);
      for (const id of files.get(file) ?? []) if (!found.has(id)) found.set(id,'Wikiと共通の参照先 · '+file);
    }
    if (!found.size) continue;
    const caption = s => s.replace(/\[([^\]]+)\]\([^)]+\)/gu,'$1').replace(/https?:\/\/\S+/gu,'…');
    const title = line.startsWith('|') && line.split('|')[1].trim() || heading;
    const id = add(['wiki',i],{kind:'wiki',label:'Wiki',title:caption(title),
      path:index.wiki,line:i+1,heading:caption(heading)});
    for (const [target,why] of found) link(id,target,why,{shared:why.startsWith('Wikiと共通')});
  }
  return page('モデルと変更の確認先',asset('wiki-map.html'),asset('wiki-map.css'),asset('wiki-map.js'),
    {project:index.project,asOf:index.as_of,repo,commit,nodes,edges,gaps:[...gaps],focus,related,
      features:[...features].map(([name,models])=>({name,models:[...models]}))});
}
