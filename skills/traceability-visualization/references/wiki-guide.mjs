import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { regularPath } from './decision-input.mjs';

// The same small Markdown vocabulary works in the Wiki and in a one-off
// supplement on stdin. It can label a view but never add a model relationship.
const inline = /\[([^[\]]+)\]\(([^()\s]+)\)(?:\s*`([^`]+)`)?/gu;
const codes = line => [...line.matchAll(/`([^`]+)`/gu)].map(m=>m[1]);
const manual = /^>\s*\[!WARNING\]\s*$/iu;
const comparison = /^>\s*\*\*(?:照合|Compare)\*\*/iu;
const question = /^>\s*\*\*(?:確認事項|Question)\*\*\s*/iu;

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

export function guideEntries(markdown,supplement,{wiki,nodes,names,ticket,gaps,bindings,checks,inputs,ui}) {
  const lines = [], areas = new Map(), alerts = [], scenarios = [], sources = new Map();
  function resolve(key) {
    const [name,rev,...extra] = key.split('@');
    if (extra.length || rev!=null && !/^[1-9]\d*$/u.test(rev)) return;
    const ids = names.get(name);
    if (ids?.size!==1) return;
    const [id] = ids;
    if (!rev || String(nodes[id].ref.observed_revision)===rev) return id;
  }
  // A Wiki link alone never grants access to a file.
  function source(files,path) {
    if (!files?.has(path)) return [];
    if (!sources.has(path)) {
      try {
        sources.set(path,readFileSync(regularPath(path),'utf8').split(/\r?\n/u));
      } catch {
        sources.set(path,[]);
      }
    }
    return sources.get(path);
  }
  function matches(files,step) {
    if (!step.line) return !step.code && files?.has(step.path);
    const rows=source(files,step.path), end=step.endLine || step.line;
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
  function point(line,at) {
    const title = /^>\s*\*\*(.+?)\*\*/u.exec(line)?.[1] || ui('Wikiの要確認箇所');
    const targets = codes(line.replace(inline,'')).map(resolve).filter(id=>id!=null);
    return {category:'conflict',title,targets:[...new Set(targets)],evidence:evidence(line),...at};
  }
  // Match a single, literal slot in the cited line. Only labels already
  // written in the Wiki can leave the reader, never captured source text.
  // Avoid rounding large quantities or treating a version as a decimal.
  const decimalKey = s => s.includes('.') ? s.replace(/0+$/u,'').replace(/\.$/u,'') : s;
  function observe(ref,pattern,values,quantity) {
    const [prefix,suffix,extra] = pattern.split('{}');
    if (!prefix || suffix==null || extra!=null || !ref.line || ref.endLine) return;
    const parts = source(inputs,ref.path)[ref.line-1]?.split(prefix);
    // A nearby fallback_provider is not the original provider.
    if (parts?.length!==2 || (/^[\w$]/u.test(prefix) && /[\w$.-]$/u.test(parts[0]))) return;
    const tail=parts[1];
    if (!values.length || quantity) {
      const number=/^\d+(?:\.\d+)*/u.exec(tail)?.[0];
      if (!number || !suffix || !tail.startsWith(suffix,number.length)) return;
      if (!quantity) return number;
      if (!/^\d+(?:\.\d+)?$/u.test(number)) return;
      const labels=values.filter(v=>decimalKey(v)===decimalKey(number));
      return labels.length===1 ? labels[0] : undefined;
    }
    const found = values.filter(v=>tail.slice(0,v.length).toLowerCase()===v.toLowerCase() &&
      (suffix ? tail.startsWith(suffix,v.length) : !tail.slice(v.length).trim()));
    if (found.length===1) return found[0];
  }
  function compare(header,block,at) {
    const kind=header.replace(comparison,'').trim().replace(/^Number(?=\s|$)/iu,'数値'), values=codes(kind);
    const quantity=/^数値\s+`\d+(?:\.\d+)?`(?:\s+`\d+(?:\.\d+)?`)+$/u.test(kind);
    const [line='',...rows]=block;
    const alert=point(line,at);
    const seen=new Set(), locations=new Set(), examples=[];
    let unknown=!at.path || !/^>\s*\*\*.+?\*\*/u.test(line) || alert.evidence.some(ref=>ref.id!=null) ||
      codes(line.replace(inline,'')).map(resolve).some(id=>id==null || nodes[id].inactive) ||
      !(quantity || kind==='数値' || /^`[^`]+`(?:\s+`[^`]+`)+$/u.test(kind));
    for (const row of rows) {
      if (question.test(row)) {
        alert.question=row.replace(question,'').trim();
        continue;
      }
      const [match]=row.matchAll(inline);
      const ref=match && destination(match[2],true);
      if (!ref || !match[3] || row.slice(1).trim()!==match[0]) { unknown=true; continue; }
      const value=at.path && observe(ref,match[3],values,quantity);
      locations.add(ref.path+'#'+ref.line);
      const detail=!value?' · '+ui('値を確認できません'):values.length?' · '+value:'';
      const entry={...ref,label:match[1]+detail};
      // Show both sides in the two visible slots, even after a partial fix.
      if (!value) { unknown=true; examples.unshift(entry); }
      else if (seen.has(value)) alert.evidence.push(entry);
      else { seen.add(value); examples.push(entry); }
    }
    if (locations.size<2) unknown=true;
    if (unknown || seen.size!==1) alerts.push({...alert,evidence:[...examples,...alert.evidence],
      comparison:unknown?'unknown':'different'});
  }
  function read(text,path) {
    let fence, table, warning;
    const rows=text.split(/\r?\n/u).map(line=>line.replace(/^ {1,3}(?=>)/u,''));
    for (let i=0;i<rows.length;i++) {
      const line=rows[i];
      const marker = /^ {0,3}(`{3,}|~{3,})/u.exec(line)?.[1];
      if (fence) { if (marker?.startsWith(fence)) fence=undefined; continue; }
      if (marker) { fence=marker; table=warning=undefined; continue; }
      const at = path ? {path,line:i+1} : {};
      if (warning!==true && comparison.test(line)) {
        const block=[];
        while (rows[i+1]?.startsWith('>') && !manual.test(rows[i+1]) && !comparison.test(rows[i+1])) block.push(rows[++i]);
        compare(line,block,at);
        table=warning=undefined;
        continue;
      }
      if (manual.test(line)) { warning=true; continue; }
      if (warning && line.startsWith('>')) {
        if (warning===true) {
          if (!line.slice(1).trim()) continue;
          warning=point(line,at);
          alerts.push(warning);
        } else if (question.test(line)) {
          warning.question=line.replace(question,'').trim();
        }
        continue;
      }
      warning=false;
      if (line.startsWith('|')) {
        const cells = line.split('|').slice(1,-1).map(s=>s.trim());
        const header = cells.join('|');
        if (header==='領域|モデルIDの接頭辞' || header==='Area|Model ID prefix') {
          table='area';
          continue;
        }
        if (header==='モデル|条件|処理の流れ|テスト' || header==='Model|Condition|Flow|Tests') {
          table='model';
          continue;
        }
        if (table && /^:?-+/u.test(cells[0])) continue;
        if (table==='area' && cells.length===2) {
          for (const prefix of codes(cells[1])) {
            if (areas.has(prefix) && areas.get(prefix)!==cells[0]) {
              gaps.add(ui('領域の指定が重複')+' · '+prefix);
              areas.set(prefix,null);
            } else areas.set(prefix,cells[0]);
          }
          continue;
        }
        if (table==='model' && cells.length===4) {
          const key = codes(cells[0])[0] || '';
          const id = resolve(key);
          const steps = evidence(cells[2],true), tests = evidence(cells[3]);
          const changed=steps.filter(s=>!matches(bindings.get(id),s));
          if (id!=null && key.includes('@') && cells[1] && steps.length && !changed.length && !nodes[id].inactive) {
            for (const test of tests) test.registered=matches(checks.get(id),test);
            scenarios.push({id,condition:cells[1],steps,tests,...at});
          } else {
            alerts.push({category:'conflict',title:ui('条件表の版・参照行を確認')+' · '+cells[1],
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
