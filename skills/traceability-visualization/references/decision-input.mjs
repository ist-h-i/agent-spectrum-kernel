// Only the trusted profile chooses roots. A locator can never add a file to the profile.
import { lstatSync, readFileSync } from 'node:fs';
import { dirname, join, parse, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { original } from './language.mjs';
import { build } from './matrix.mjs';
import { core, date, hash, list, name, reference, requireValue, reason, semanticPath } from './sources.mjs';

const validator = resolve(core, 'scripts/json-schema-validation.mjs');
const { validateSchemaValue } = await import(pathToFileURL(validator));
const schemas = Object.fromEntries(['annotations','change','impact'].map(id =>
  [id, JSON.parse(readFileSync(new URL('./schemas/decision-' + id + '.schema.json', import.meta.url), 'utf8'))]));

export function validate(id, doc) {
  const errors = validateSchemaValue(doc, schemas[id]);
  requireValue(!errors.length, id + ' ' + errors.slice(0,3).join(' / '));
  // JSON Schema checks the shape. Match each structured ID to its declared
  // kind even for optional conditions and before-only references.
  function checkRefs(value) {
    if (!value || typeof value !== 'object') return;
    if (Object.hasOwn(value, 'artifact_id')) reference(value);
    else for (const child of Object.values(value)) checkRefs(child);
  }
  checkRefs(doc);
  return doc;
}

export function regularPath(path, directory = false) {
  path = resolve(path);
  let current = parse(path).root;
  for (const part of path.slice(current.length).split(sep).filter(Boolean)) {
    current = join(current, part);
    requireValue(!lstatSync(current).isSymbolicLink(), 'シンボリックリンクは対象外');
  }
  const stat = lstatSync(current);
  requireValue(directory ? stat.isDirectory() : stat.isFile(), '対象の形式が不正');
  return path;
}

export const keyOf = r => JSON.stringify([r.namespace, r.kind, r.artifact_id, r.item_id]);
export function refOf({ namespace, kind, artifact_id, item_id, revision }) {
  return { namespace, kind, artifact_id, ...(item_id ? { item_id } : {}), observed_revision:revision };
}
export function exact(rows, ref) {
  reference(ref);
  const row = rows.get(keyOf(ref));
  requireValue(row && ref.observed_revision && row.revision === ref.observed_revision,
    '一意の項目と対象版が必要 {0}',keyOf(ref));
  return row;
}

export function snapshot(file, asOf, changes, read, onScope, locale) {
  const msg = locale?.message ?? original;
  const profile = read(file);
  const base = dirname(resolve(file));
  const roots = new Map();
  const blocked = [];
  profile.projects = list(profile.projects).map(p => {
    const root = resolve(base, name(p.root));
    try {
      roots.set(p.namespace, regularPath(root, true));
      return p;
    } catch {
      // No visits for this root. Keep its namespace so matrix cells remain unknown.
      blocked.push({ namespace:p.namespace, code:'input', message:msg('対象ルートを取得できません') });
      return { namespace:p.namespace, root:'.' };
    }
  });
  // Absence from the resolved catalog alone cannot prove an ID was removed.
  const declared = new Set();
  const trace = build(profile, base, { asOf:date(asOf), changes, msg, onScope(scope) {
    for (const { row } of scope.records) declared.add(keyOf(row));
    onScope?.(scope);
  } });
  if (locale && profile.title == null) trace.title = locale.ui(trace.title);
  const rows = new Map(trace.records.map(row => [row.key, row]));
  return { trace, rows, roots, blocked, declared };
}

export function checkSource(snapshot, row, source) {
  const { path, namespace, sha256, anchor } = source;
  requireValue(!row.external_index && namespace === row.namespace && path === row.source.path,
    '対象の正本と出典が異なります');
  const bytes = readFileSync(regularPath(resolve(snapshot.roots.get(namespace), path)));
  requireValue(hash(bytes) === sha256, '出典の内容が変更されています');
  const text = bytes.toString('utf8');
  const pos = text.indexOf(name(anchor));
  requireValue(pos !== -1 && text.lastIndexOf(anchor) === pos, '目印が一意に見つかりません');
  if (row.source.pointer) {
    const item = JSON.parse(text)[Number(row.source.pointer.slice(1))];
    requireValue(JSON.stringify(item).includes(anchor), '別項目の目印です');
  } else if (/\.(?:[mc]?[jt]sx?|py)$/iu.test(path)) {
    // A test file may own many independent acceptance items.
    const line = text.slice(0, pos).split('\n').length;
    const end = row.checks.find(c => c.path === path && c.namespace === namespace && c.line > row.source.line);
    requireValue(end && line >= row.source.line && line <= end.line, '別の検査の目印です');
  }
}

export function annotationsFor(snapshot, doc, gaps, msg = original) {
  if (!doc) return [];
  const result = [];
  for (const [index, a] of validate('annotations', doc).annotations.entries()) {
    try {
      const subject = exact(snapshot.rows, a.subject);
      const basis = exact(snapshot.rows, a.basis);
      const links = subject.links.filter(l => l.key === basis.key);
      requireValue(a.via === 'unlinked' ? !links.length :
        links.some(l => l.relation === a.via && l.observed_revision === basis.revision),
      '正本の参照種別または版が一致しません');
      checkSource(snapshot, subject, a.source);
      // Keep a conditional link visible even if its condition is stale.
      // applicability() requires a matching, current observation for it.
      for (const ref of a.when_all ?? []) reference(ref);
      const identity = [basis.namespace, basis.kind, basis.artifact_id, basis.item_id].filter(Boolean).join('/');
      const marker = '[' + a.meaning + ' ' + identity + '@' + basis.revision + ']';
      if (a.standing === 'recorded' && !a.source.anchor.includes(marker)) {
        gaps.push(msg('注釈 {0} の意味を正本で照合できないため候補として扱います',index+1));
        result.push({ ...a, standing:'proposed' });
      } else result.push(a);
    } catch (error) {
      gaps.push(msg(ui => ui('注釈 {0} を除外　{1}',index+1,reason(error,ui))));
    }
  }
  return result;
}

// Rebuild from the original paths after rendering. Include evidence and tool bytes
// in the case digest without changing the traceability evidence fingerprint.
export function inputReader() {
  const inputs = new Map();
  const read = path => {
    const file = regularPath(path);
    const bytes = readFileSync(file);
    inputs.set(file, hash(bytes));
    return JSON.parse(bytes.toString('utf8'));
  };
  function identify(snapshot, options) {
    const runtime = [validator, semanticPath, ...['sources','matrix','decision-input','decision-impact','decision-graph','decision-evaluation','decision-report']
      .map(n => resolve(import.meta.dirname, n + '.mjs'))].map(p => hash(readFileSync(p)));
    return hash(JSON.stringify([runtime, schemas, options, [...inputs], snapshot.trace.fingerprint, snapshot.blocked]));
  }
  return { read, identify };
}
