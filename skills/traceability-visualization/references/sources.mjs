// Local projections only. Never import, evaluate or run a source file.
import { original, keepNotes } from './language.mjs';
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const parent = resolve(import.meta.dirname, '../../..');
export const core = ['.agents', '.claude'].includes(basename(parent)) ? dirname(parent) : parent;
export const semanticPath = resolve(core, 'scripts/semantic-id.mjs');
const { traceKinds:kinds, validateId, validateItem, parseId } = await import(pathToFileURL(semanticPath));
export { parseId, validateId, validateItem, kinds };
const { validateJsonSchema } = await import(pathToFileURL(resolve(core, 'scripts/json-schema-validation.mjs')));

export const hash = (data) => createHash('sha256').update(data).digest('hex');
export function requireValue(condition, message, ...values) {
  if (condition) return;
  const error = new Error(original(message,...values));
  error.describe = ui => ui(message,...values);
  throw error;
}
// Keep CLI errors and machine output intact. Translate the validation reason
// only where a report includes it alongside a path or an annotation.
export const reason = (error,ui) => error.describe?.(ui) ?? error.message;
const validString = (s) => typeof s === 'string' && s.trim() === s && s.length > 0 && !/[\0-\x1f]/u.test(s);
export function name(s) {
  requireValue(validString(s), '空または不正な文字列');
  return s;
}
export function date(value) {
  requireValue(/^\d{4}-\d{2}-\d{2}$/u.test(name(value)) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().startsWith(value), '日付は実在する YYYY-MM-DD が必要');
  return value;
}
export function revision(value) {
  requireValue(Number.isSafeInteger(value) && value > 0, '版と行番号は正の整数が必要');
  return value;
}
export function list(values = []) {
  requireValue(Array.isArray(values), '配列が必要');
  return values;
}
const strings = (xs) => [...new Set(list(xs).map(name))];
export function fields(obj, allowed) {
  requireValue(obj && typeof obj === 'object' && !Array.isArray(obj), 'オブジェクトが必要');
  for (const field of Object.keys(obj)) requireValue(allowed.includes(field), '未対応の項目 {0}',field);
}
const vocab = {
  kind: kinds, priority: ['P0','P1','P2','P3'], criticality: ['critical','high','medium','low'],
  enforcement: ['required','advisory','informational'],
  lifetime: ['business','architecture','compatibility','implementation'],
};
const dates = ['date','created_at','decided_at','effective_from','effective_until','review_due','updated_at'];
const labels = ['title','status','owner','authority','system','component','layer','note'];
const relations = {
  upstream_refs: 'upstream', constraint_refs: 'constraint', supersedes: 'supersedes',
  related_spec_refs: 'related', context_refs: 'context',
};
const adrFields = new Set(['status','revision','applies_to','scope','priority','enforcement','criticality',
  'owner','authority','system','component','layer',...dates,...Object.keys(relations)]);
const refKeys = ['namespace','kind','artifact_id','item_id','observed_revision'];
export function reference(raw, ns) {
  const ref = { namespace: ns, ...raw };
  fields(ref, refKeys);
  name(ref.namespace);
  validateId(ref.artifact_id, ref.kind);
  if (ref.item_id !== undefined) validateItem(ref.item_id);
  if (ref.kind !== undefined) requireValue(kinds.includes(ref.kind), '不明な参照種別');
  if (ref.observed_revision !== undefined) revision(ref.observed_revision);
  return ref;
}

export function record(raw, namespace, source) {
  fields(raw, ['artifact_id','item_id','revision','applies_to',...Object.keys(vocab),...dates,...labels,...Object.keys(relations)]);
  const data = { namespace, kind: raw.kind, artifact_id: validateId(raw.artifact_id, raw.kind) };
  requireValue(kinds.includes(raw.kind), '種別が未指定または不明');
  if (raw.item_id !== undefined) data.item_id = validateItem(raw.item_id);
  if (raw.revision !== undefined) data.revision = revision(raw.revision);
  for (const field of labels) if (raw[field] !== undefined) data[field] = name(raw[field]);
  for (const [field, choices] of Object.entries(vocab)) {
    if (raw[field] === undefined) continue;
    requireValue(choices.includes(raw[field]), '不明な値 {0}',field);
    data[field] = raw[field];
  }
  for (const field of dates) if (raw[field] !== undefined) data[field] = date(raw[field]);
  if (data.effective_from && data.effective_until)
    requireValue(data.effective_from < data.effective_until, '適用期間が不正');
  data.title ??= data.item_id ?? data.artifact_id;
  data.status ??= 'unknown';
  const links = Object.entries(relations).flatMap(([key, relation]) =>
    list(raw[key]).map((r) => ({ relation, ref: reference(r, namespace) })));
  return { ...data, source, applies_to: strings(raw.applies_to), links, checks: [], gaps: [] };
}

// Keep the author's literal ID and any qualification on the status. A Date
// without an explicit decision is never promoted into a decision date.
function readAdr(text) {
  const lines = text.split(/\r?\n/u);
  const line = lines.findIndex(s => /^#\s/u.test(s));
  const heading = lines[line]?.match(/^#\s+(\S+)\s*:\s*(.+)$/u);
  requireValue(heading, 'ADRの見出しを解決できない');
  const [, artifact_id, title] = heading;
  validateId(artifact_id, 'adr');
  const raw = { kind: 'adr', artifact_id, title: title.trim() };
  const header = lines.slice(line + 1).join('\n').split(/^#/mu, 1)[0];
  const info = [];
  const keys = new Set();
  for (const match of header.matchAll(/^[ \t]*(?:[-*][ \t]+)?([A-Za-z_ ]+):[ \t]*(.*)$/gmu)) {
    const key = match[1].trim().toLowerCase().replace(/ +/gu, '_');
    const value = match[2].trim();
    const field = ['upstream','extends'].includes(key) ? 'upstream_refs' : key;
    if (!adrFields.has(field)) continue;
    requireValue(value, 'ADRの値を1行で指定 {0}',key);
    requireValue(!keys.has(field), 'ADRの項目が重複 {0}',key);
    keys.add(field);
    if (key === 'status') {
      const token = value.match(/^[A-Za-z_]+(?=\s|\.|$)/u)?.[0];
      raw.status = token?.toLowerCase() ?? 'unknown';
      if (value !== token) info.push('Status: ' + value);
      const inline = value.match(/\bDate:\s*(\d{4}-\d\d-\d\d)\b/iu);
      if (inline) {
        requireValue(!keys.has('date'), 'ADRの日付が重複');
        keys.add('date');
        raw.date = inline[1];
      }
    } else if (key === 'revision') raw.revision = Number(value);
    else if (key === 'applies_to') raw.applies_to = value.split(/\s*,\s*/u);
    else if (Object.hasOwn(relations, key) && (key !== 'supersedes' || value.startsWith('[')))
      raw[key] = list(JSON.parse(value));
    else if (['supersedes','extends','upstream'].includes(key) && !/^none\.?$/iu.test(value)) {
      // Free-form prose and shorthand ranges remain visible, never guessed.
      const refs = value.split(/\s*,\s*/u);
      if (refs.every(id => /^\S+$/u.test(id))) {
        raw[field] = refs.map(id => ({ kind:'adr', artifact_id:validateId(id, 'adr') }));
      } else info.push(match[0]);
    } else if (key === 'scope') info.push('Scope: ' + value);
    else if (!['supersedes','extends','upstream'].includes(key)) raw[key] = value;
  }
  if (info.length) raw.note = info.join(' / ');
  const qualified = ['accepted','active'].includes(raw.status) && info.some((s) => s.startsWith('Status: '));
  return { raw, line: line + 1, qualified };
}

function testName(line) {
  const literal = line.match(/^(?:test|it)\(\s*(?:"([^"\\]+)"|'([^'\\]+)')\s*,/u);
  const acceptance = line.match(/^acceptanceTest\("([^"]+)",\s*"([^"]+)"/u);
  const py = line.match(/^def (test_\w+)\(/u);
  return { selector:literal?.[1] ?? literal?.[2] ?? acceptance?.[2] ?? py?.[1], item:acceptance?.[1] };
}

// Look for collisions throughout the file, including calls with no annotation.
// The guard is deliberately broader than the supported annotation grammar.
function selectorCounts(text, path, issue) {
  const counts = new Map();
  const count = (s) => counts.set(s, (counts.get(s) ?? 0) + 1);
  if (/\.py$/iu.test(path)) {
    for (const [, selector] of text.matchAll(/^[\t ]*(?:async\s+)?def\s+(test_\w+)\s*\(/gmu)) count(selector);
    return counts;
  }
  // Read separators at the call site. Stripping comments from the whole
  // source would lose calls after a quoted URL or inside a template.
  const token = /\s+|\/\/.*|\/\*[\s\S]*?\*\/|[\w$]+|"(?:\\[\s\S]|[^"\\\r\n])*"|'(?:\\[\s\S]|[^'\\\r\n])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60|./uy;
  function next() {
    while (token.lastIndex < text.length) {
      const [part] = token.exec(text);
      if (!/^(?:\s|\/\/|\/\*)/u.test(part)) return part;
    }
  }
  // A dot on a preceding comment line is not a member-access operator.
  for (const call of text.matchAll(/(?<!\.[^\S\r\n\u2028\u2029]*)\b(?:test|it|acceptanceTest)\b/gu)) {
    token.lastIndex = call.index + call[0].length;
    let op = next();
    while (op === '.') { next(); op = next(); }
    if (op !== '(') continue;
    let arg = next();
    if (call[0] === 'acceptanceTest') {
      if (next() !== ',') continue;
      arg = next();
    }
    if (!arg || !/^["'\x60]/u.test(arg)) continue;
    if (arg.length < 2 || arg.includes('\\')) {
      issue('ambiguous_selector', ui => path + ' ' + ui('テスト名のエスケープまたは引用符を確認'));
    } else count(arg.slice(1, -1));
  }
  return counts;
}

function readTests(text, path, namespace, add, checks, issue) {
  requireValue(/\.(?:[mc]?[jt]sx?|py)$/iu.test(path), 'テスト記法が対象外');
  const lines = text.split(/\r?\n/u);
  const counts = selectorCounts(text, path, issue);
  let spec;
  const before = checks.length;
  for (let i = 0; i < lines.length; i++) {
    const hit = lines[i].match(/^\s*(?:\/\/|#|\/\*\*?|\*)\s*@(trace|acceptance|spec)\b(.*)$/u);
    if (!hit) continue;
    const line = i + 1;
    try {
      let json = hit[2].trim().replace(/\s*\*\/$/u, '');
      if (json === '{') {
        while (++i < lines.length) {
          const part = lines[i].replace(/^\s*(?:\*|\/\/|#)?\s*/u, '').trimEnd();
          json += part;
          if (part === '}') break;
        }
      }
      if (hit[1] === 'spec') spec = undefined;
      const raw = JSON.parse(json);
      if (hit[1] === 'spec') {
        requireValue(raw.artifact_type === 'spec', '不明な @spec');
        const { artifact_type, context_ref, ...metadata } = raw;
        validateId(metadata.artifact_id, 'spec');
        revision(metadata.revision);
        if (context_ref !== undefined) metadata.note = [metadata.note, name(context_ref)].filter(Boolean).join(' · ');
        spec = metadata;
        continue;
      }
      let nextLine = i + 1;
      while (nextLine < lines.length && ['', '*/'].includes(lines[nextLine].trim())) nextLine++;
      const next = lines[nextLine]?.trim() ?? '';
      const { selector, item } = testName(next);
      const source = { path, line };
      let ref;
      if (hit[1] === 'acceptance') {
        requireValue(spec && (!item || item === raw.item_id), '@spec または項目IDが不一致');
        fields(raw, ['item_id','lifetime','title','target','check_kind',...Object.keys(relations)]);
        const { item_id, lifetime } = raw;
        const data = { ...spec, kind:'specification', item_id:name(item_id), lifetime:lifetime ?? spec.lifetime,
          title:raw.title ?? selector, applies_to:spec.applies_to ?? [raw.target ?? namespace] };
        for (const key of Object.keys(relations)) {
          if (raw[key] !== undefined) data[key] = [...list(spec[key]), ...list(raw[key])];
        }
        add(record(data, namespace, source), true);
        ref = { artifact_id: spec.artifact_id, kind: 'specification', item_id, namespace, observed_revision: spec.revision };
      } else {
        const { target, selector: declared, check_kind, ...identity } = raw;
        ref = reference(identity, namespace);
        requireValue(!declared || selector === declared, 'テスト名が selector と不一致');
      }
      const check = { path, line: nextLine + 1, namespace, selector: name(selector),
        target: name(raw.target ?? namespace), kind: name(raw.check_kind ?? 'unit') };
      if (counts.get(selector) !== 1) {
        issue('ambiguous_selector', ui => path + ':' + check.line + ' ' + ui('テスト名の重複') + ' ' + selector);
        continue;
      }
      checks.push({ ref, check });
    } catch (error) {
      issue('annotation', ui => path + ':' + line + ' ' + (error instanceof SyntaxError ? ui('JSONの記法を確認') : reason(error,ui)));
    }
  }
  if (before === checks.length) issue('unmapped_test', ui => path + ' ' + ui('対応する検査を特定できない'));
}

export function safe(path) {
  requireValue(!/[\\:]/u.test(name(path)) && path.split('/').every((part) =>
    part && !/^(?:\.{1,2}|\.git|\.env(?:\..*)?|\.npmrc|credentials|id_rsa|id_ed25519|.*\.(?:key|pem|p12))$/iu.test(part)),
  '不正な相対パス');
  return path;
}
export function readProject(config, base, issues, msg = original) {
  fields(config, ['namespace','root','adrs','records','indexes','models','tests','inputs','evidence','bindings']);
  const namespace = name(config.namespace);
  requireValue(!namespace.includes(':'), '名前空間に : は使用できない');
  const root = resolve(base, name(config.root));
  const records = [], checks = [], runs = [], evidenceFiles = [], sources = [], contexts = [], models = [], seen = new Set();
  const bindings = [...list(config.bindings)];
  const project = { namespace, state: 'available', fingerprint: null };
  function issue(code, message) {
    project.state = 'unavailable';
    issues.push({ namespace, code, message:msg(message) });
  }
  function add(row, fromTest = false) {
    records.push({ row, fromTest });
  }
  function parse(path, role, text) {
    const source = { path, line: 1 };
    if (role === 'adrs') {
      const { raw, line, qualified } = readAdr(text);
      const row = record(raw, namespace, { path, line });
      if (qualified) row.qualified = true;
      add(row);
    } else if (role === 'tests') readTests(text, path, namespace, add, checks, issue);
    else if (role === 'records') {
      const doc = JSON.parse(text);
      for (const [i, raw] of (Array.isArray(doc) ? doc : [doc]).entries()) {
        const location = Array.isArray(doc) ? { path, pointer:'/' + i } : source;
        try { add(record(raw, namespace, location)); }
        catch (error) { issue('record', ui => path + (location.pointer ? '#' + location.pointer : '') + ' ' + reason(error,ui)); }
      }
    } else if (role === 'models') {
      const model = JSON.parse(text);
      const errors = validateJsonSchema(model, { schemaPath:resolve(core, 'schemas/architecture-model.schema.json') });
      requireValue(!errors.length, '構造モデルの形式が不正');
      const claims = new Map(model.claims.map(c => [validateId(c.id, 'claim'), []]));
      const ids = new Set();
      requireValue(claims.size === model.claims.length, '構造モデルの主張が重複');
      for (const e of model.elements) {
        requireValue(!ids.has(e.id) && claims.has(e.claim), '要素の重複または不明な主張');
        ids.add(validateId(e.id, e.type));
        claims.get(e.claim).push(e.id);
      }
      // Validate the complete local mapping before publishing any context.
      const links = [];
      for (const claim of model.claims) for (const s of claim.sources) {
        if (!s.spec_ref) continue;
        requireValue(s.role === 'spec', '仕様以外の参照');
        const ref = reference({ ...s.spec_ref, kind:'specification' }, namespace);
        links.push({ path, ref, claim:claim.id, elements:claims.get(claim.id) });
      }
      contexts.push(...links);
      models.push({ namespace, path, model });
      if (!links.length) issues.push({ code:'unmapped_model', namespace, message:msg(ui => path + ' ' + ui('spec_ref なし')) });
    } else if (role === 'indexes') {
      // A foreign index has independent freshness rules. Keep it navigational.
      const index = JSON.parse(text);
      if (index.source_scope !== undefined)
        requireValue(index.source_scope?.namespace === namespace, '仕様索引の名前空間が一致しない');
      requireValue(list(index.items).length, '項目のない外部索引');
      for (const item of index.items) {
        fields(item.spec_ref, ['artifact_id','item_id','observed_revision']);
        const { artifact_id, item_id, observed_revision } = item.spec_ref;
        const row = record({ kind: 'specification', artifact_id, item_id: name(item_id), revision: revision(observed_revision),
          title: item.title, status: item.status, lifetime: item.lifetime, applies_to: item.applies_to ?? [namespace],
          constraint_refs: item.constraint_refs, related_spec_refs: item.related_spec_refs, context_refs: item.context_refs },
        namespace, { path: safe(item.source.path), line: revision(item.source.line ?? 1),
          ...(item.source.pointer !== undefined ? { pointer:name(item.source.pointer) } : {}) });
        row.external_index = path;
        row.gaps.push(...strings(item.gaps));
        keepNotes(row.gaps);
        row.gaps.push(msg(ui => ui('外部索引の鮮度と正本を確認') + ' ' + path));
        for (const check of list(item.checks)) row.checks.push({ namespace, path: safe(check.path),
          line: revision(check.line ?? 1), kind: name(check.kind), selector: name(check.selector),
          target: name(check.target ?? namespace), status: 'unverified', observed_revision });
        add(row);
      }
    } else if (role === 'evidence') runs.push({ path, run: JSON.parse(text) });
  }
  function visit(path, role) {
    try {
      let file = root;
      for (const part of safe(path).split('/')) {
        file = join(file, part);
        requireValue(!lstatSync(file).isSymbolicLink(), 'シンボリックリンクは対象外');
      }
      const stat = lstatSync(file);
      if (stat.isDirectory()) {
        const names = readdirSync(file).sort();
        requireValue(names.length > 0, '空の入力ディレクトリ');
        for (const child of names) visit(path + '/' + child, role);
        return;
      }
      requireValue(stat.isFile(), '通常ファイルが必要');
      requireValue(role !== 'adrs' || /\.md$/iu.test(path), 'Markdown以外の入力');
      requireValue(!seen.has(path), '入力の重複');
      seen.add(path);
      const bytes = readFileSync(file);
      // Keep raw observation identities separate from the inputs they verify.
      if (role === 'evidence') evidenceFiles.push({namespace,path,sha256:hash(bytes)});
      else sources.push([role, path, hash(bytes)]);
      if (role !== 'inputs') parse(path, role, new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      else if (/\.(?:[mc]?[jt]sx?|py)$/iu.test(path)) {
        // File headers only. Once code or a block comment starts, a line
        // resembling an annotation may be part of a string or example.
        const prefix = /\.py$/iu.test(path) ? '#' : '//';
        for (const [index,raw] of bytes.toString('utf8').split(/\r?\n/u).entries()) {
          if (!index && prefix === '//' && raw.startsWith('#!')) continue;
          const line = raw.trim();
          if (!line) continue;
          if (!line.startsWith(prefix)) break;
          const match = line.slice(prefix.length).match(/^\s*@ask-implements\b(.*)$/u);
          if (!match) continue;
          try {
            const {symbol,...id} = JSON.parse(match[1]);
            if (symbol !== undefined) name(symbol);
            const ref = reference(id,namespace);
            requireValue(ref.kind && ref.observed_revision,'種別と版が必要');
            bindings.push({path,symbol,ref});
          } catch { issue('annotation',path + ' @ask-implements'); }
        }
      }
    } catch (error) {
      issue('input', ui => path + ' ' + (error instanceof SyntaxError ? ui('JSONの記法を確認') : error.code ?? reason(error,ui)));
    }
  }
  for (const role of ['adrs','records','indexes','models','tests','inputs','evidence'])
    for (const path of strings(config[role]).sort()) visit(path, role);
  if (!sources.length) issue('input', '読み取れる入力なし');
  project.fingerprint = hash(JSON.stringify([namespace, sources]));
  return { project, records, checks, runs, evidenceFiles, sources, contexts, models, bindings };
}
