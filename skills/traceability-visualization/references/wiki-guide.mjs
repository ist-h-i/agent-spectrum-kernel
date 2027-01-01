import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { regularPath } from './decision-input.mjs';

// The same small Markdown vocabulary works in the Wiki and in a one-off
// supplement on stdin. It can label a view but never add a model relationship.
const inline = /\[([^[\]]+)\]\(([^()\s]+)\)(?:\s*`([^`]+)`)?/gu;
const codes = line => [...line.matchAll(/`([^`]+)`/gu)].map(m=>m[1]);

export function destination(url,implementation=false) {
  if (/^(?:[a-z]+:|[/#])|[\\?%]/iu.test(url)) return;
  const [raw,anchor,extra] = url.split('#');
  if (extra!==undefined) return;
  const path = posix.join('.ask',raw);
  if (!path || path==='..' || path.startsWith('../')) return;
  const range = /^L([1-9]\d*)(?:-L([1-9]\d*))?$/u.exec(anchor);
  if (anchor!=null && !range && (implementation || /^L/u.test(anchor))) return;
  if (!range) return {path};
  const line=Number(range[1]), endLine=range[2] && Number(range[2]);
  if (endLine && endLine<line) return;
  return {path,line,endLine};
}

export function guideEntries(markdown,supplement,{wiki,nodes,names,ticket,gaps,bindings,checks}) {
  const lines = [], areas = new Map(), alerts = [], scenarios = [], sources = new Map();
  function resolve(key) {
    const [name,rev,...extra] = key.split('@');
    if (extra.length || rev!=null && !/^[1-9]\d*$/u.test(rev)) return;
    const ids = names.get(name);
    if (ids?.size!==1) return;
    const [id] = ids;
    if (!rev || String(nodes[id].ref.observed_revision)===rev) return id;
  }
  // Open only files already selected by a matching implementation or test
  // binding. An inline destination on its own grants no file access.
  function matches(files,step) {
    if (!files?.has(step.path)) return false;
    if (!step.line) return !step.code;
    if (!sources.has(step.path)) {
      const file=regularPath(step.path);
      sources.set(step.path,readFileSync(file,'utf8').split(/\r?\n/u));
    }
    const rows=sources.get(step.path), end=step.endLine || step.line;
    return Boolean(rows[step.line-1]?.trim() && rows[end-1]?.trim() && (!step.code || rows[step.line-1].includes(step.code)));
  }
  function evidence(text,implementation=false) {
    const refs = [];
    let end = 0;
    for (const match of text.matchAll(inline)) {
      const [raw,label,url,code] = match;
      // One complete link per step. Never bridge a broken or missing step.
      if (implementation && (!label.trim() || text.slice(end,match.index).trim()!==(end?'→':''))) return [];
      end=match.index+raw.length;
      const id = ticket(url);
      const ref = id==null ? destination(url,implementation) : {id,url:nodes[id].url};
      if (ref) refs.push({label,...ref,...(implementation && code ? {code} : {})});
      else if (implementation) refs.push({label}); // An unresolvable step prevents publishing a shorter route.
    }
    if (implementation && text.slice(end).trim()) return [];
    return refs;
  }
  function read(text,path) {
    let fence, table, warning;
    for (const [i,line] of text.split(/\r?\n/u).entries()) {
      const marker = /^ {0,3}(`{3,}|~{3,})/u.exec(line)?.[1];
      if (fence) { if (marker?.startsWith(fence)) fence=undefined; continue; }
      if (marker) { fence=marker; table=warning=undefined; continue; }
      const at = path ? {path,line:i+1} : {};
      if (/^>\s*\[!WARNING\]\s*$/iu.test(line)) { warning=true; continue; }
      if (warning && line.startsWith('>')) {
        if (warning===true) {
          const title = /^\s*>\s*\*\*(.+?)\*\*/u.exec(line)?.[1] || 'Wikiの要確認箇所';
          const refs = evidence(line);
          const targets = codes(line.replace(inline,'')).map(resolve).filter(id=>id!=null);
          warning={category:'conflict',title,targets:[...new Set(targets)],evidence:refs,...at};
          alerts.push(warning);
        } else if (line.startsWith('> **確認事項** ')) {
          warning.question=line.slice('> **確認事項** '.length).trim();
        }
        continue;
      }
      warning=false;
      if (line.startsWith('|')) {
        const cells = line.split('|').slice(1,-1).map(s=>s.trim());
        const header = cells.join('|');
        if (header==='領域|モデルIDの接頭辞' || header==='モデル|条件|処理の流れ|テスト') {
          table=cells[0];
          continue;
        }
        if (table && /^:?-+/u.test(cells[0])) continue;
        if (table==='領域' && cells.length===2) {
          for (const prefix of codes(cells[1])) {
            if (areas.has(prefix) && areas.get(prefix)!==cells[0]) {
              gaps.add('領域の指定が重複 · '+prefix);
              areas.set(prefix,null);
            } else areas.set(prefix,cells[0]);
          }
          continue;
        }
        if (table==='モデル' && cells.length===4) {
          const key = codes(cells[0])[0] || '';
          const id = resolve(key);
          const steps = evidence(cells[2],true), tests = evidence(cells[3]);
          const changed=steps.filter(s=>!matches(bindings.get(id),s));
          if (id!=null && key.includes('@') && cells[1] && steps.length && !changed.length && !nodes[id].inactive) {
            for (const test of tests) test.registered=matches(checks.get(id),test);
            scenarios.push({id,condition:cells[1],steps,tests,...at});
          } else {
            alerts.push({category:'conflict',title:'条件表の版・参照行を確認 · '+cells[1],
              targets:id!=null?[id]:[],evidence:changed.map(({code,...ref})=>ref),...at});
          }
          continue;
        }
      } else table=undefined;
      if (path) lines.push([i,line]);
    }
  }
  read(markdown,wiki);
  if (supplement) read(supplement);
  return {areas,alerts,scenarios,lines};
}
