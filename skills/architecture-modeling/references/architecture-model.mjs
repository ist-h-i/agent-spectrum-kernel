// A bounded derived index. Never execute application code or change files while inspecting it.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { markdown, projectGuide, differences, deploymentEnvironments } from './views.mjs';

export { markdown, projectGuide, differences };
const self = fileURLToPath(import.meta.url);
const skillsRoot = resolve(dirname(self), '../..');
const parent = dirname(skillsRoot);
const core = ['.agents', '.claude'].includes(basename(parent)) ? dirname(parent) : parent;
const { validateJsonSchema } = await import(pathToFileURL(resolve(core, 'scripts/json-schema-validation.mjs')));
const idHelper = resolve(core, 'scripts/semantic-id.mjs');
const { validateId, validateItem } = await import(pathToFileURL(idHelper));
const schemaPath = resolve(core, 'schemas/architecture-model.schema.json');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const canonical = (x) =>
  JSON.stringify(x, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]])
        )
      : v
  );
const same = (a, b) => canonical(a) === canonical(b);
const ordered = (rows) => [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
const generator =
  'ask.architecture-model/2@' +
  hash(
    [self, resolve(dirname(self), 'views.mjs'), schemaPath, resolve(core, 'scripts/json-schema-validation.mjs'), idHelper]
      .map((path) => hash(readFileSync(path)))
      .join(':')
  );
const tables = ['scopes', 'claims', 'elements', 'relationships', 'scenarios', 'comparisons'];
const insist = (ok, message) => {
  if (!ok) throw new Error(message);
};
const inside = (path, base) => path === base || path.startsWith(base + '/');
const covers = (s, path) =>
  s.include.some((p) => inside(path, p)) && !s.exclude.some((e) => inside(path, e.path));

function safePath(path, { exclude = false } = {}) {
  insist(
    !/[\\:\x00-\x1f\x7f]/u.test(path) &&
      path.split('/').every((part) => part && !['.', '..', '.git'].includes(part.toLowerCase())),
    'Invalid repository-relative path'
  );
  if (!exclude)
    insist(
      !/(^|\/)(\.env(\..*)?|id_(rsa|ed25519)|\.npmrc|credentials|[^/]+\.(pem|key|p12))$/iu.test(path),
      'Exclude sensitive inputs from this scope'
    );
  return path;
}

export function validate(model) {
  const errors = validateJsonSchema(model, { schemaPath });
  insist(!errors.length, errors.slice(0, 3).join('\n'));
  const maps = {};
  for (const key of tables) {
    for (const row of model[key]) validateId(row.id, key === 'elements' ? row.type : key.slice(0, -1));
    maps[key] = new Map(model[key].map((row) => [row.id, row]));
    insist(maps[key].size === model[key].length, 'Conflicting IDs in ' + key);
  }
  const get = (key, id) => {
    insist(maps[key].has(id), 'Unresolved ' + key + ' reference: ' + id);
    return maps[key].get(id);
  };
  for (const s of model.scopes) {
    for (const path of s.include) safePath(path);
    for (const e of s.exclude) safePath(e.path, { exclude: true });
  }
  const roles = {
    intended: ['requirement', 'spec', 'adr', 'contract'],
    actual: ['code', 'config', 'contract'],
    'observed-execution': ['execution'],
  };
  for (const c of model.claims) {
    const scope = get('scopes', c.scope);
    if (c.kind === 'proposed') {
      insist(['Hypothesis', 'Unknown'].includes(c.status), 'Proposals are unapproved');
      insist(!c.sources.some((r) => r.role === 'execution'), 'Proposals cannot supply execution evidence');
    } else if (c.status !== 'Unknown') {
      insist(
        c.sources.some((r) => roles[c.kind].includes(r.role)),
        'Missing primary source for ' + c.id
      );
    }
    for (const r of c.sources) {
      insist(covers(scope, safePath(r.path)), 'Out-of-scope reference in ' + c.id);
      insist(!r.end || r.end >= r.line, 'Invalid line range in ' + c.id);
      if (r.spec_ref) {
        insist(r.role === 'spec', 'Only a spec can bind a spec_ref');
        validateId(r.spec_ref.artifact_id, 'specification');
        validateItem(r.spec_ref.item_id);
      }
      if (r.role === 'execution')
        insist(c.kind === 'observed-execution', 'Keep run evidence in a separate observation');
    }
  }
  for (const e of model.elements) {
    const claim = get('claims', e.claim);
    const expected = { container: 'system', component: 'container' }[e.type];
    insist(
      expected ? e.parent && get('elements', e.parent).type === expected : !e.parent,
      'Invalid parent of ' + e.id
    );
    if (e.parent && get('claims', get('elements', e.parent).claim).kind === 'proposed')
      insist(claim.kind === 'proposed', 'Current structure cannot have a proposed parent');
  }
  deploymentEnvironments(model);
  for (const r of model.relationships) {
    const endpointClaims = [r.from, r.to].map((id) => get('claims', get('elements', id).claim));
    const fact = get('claims', r.claim);
    if (endpointClaims.some((c) => c.kind === 'proposed'))
      insist(fact.kind === 'proposed', 'Current relationship cannot depend on proposed structure');
    if (r.kind === 'deployment' && fact.kind === 'actual' && fact.status !== 'Unknown')
      insist(fact.sources.some((source) => source.role === 'config'), 'Missing deployment evidence for ' + r.id);
  }
  for (const s of model.scenarios) {
    const claim = get('claims', s.claim);
    let previous;
    for (const id of s.path) {
      const edge = get('relationships', id);
      insist(!previous || previous.to === edge.from, 'Disconnected scenario ' + s.id);
      if (get('claims', edge.claim).kind === 'proposed')
        insist(claim.kind === 'proposed', 'Proposed step in current path');
      previous = edge;
    }
  }
  for (const c of model.comparisons) {
    get('scenarios', c.scenario);
    for (const [name, kind] of [
      ['intended', 'intended'],
      ['actual', 'actual'],
      ['execution', 'observed-execution'],
    ]) {
      if (c[name]) insist(get('claims', c[name]).kind === kind, 'Wrong authority for ' + name);
    }
    for (const id of c.proposed ?? []) insist(get('claims', id).kind === 'proposed', 'Expected proposal');
  }
}

function git(root, ...args) {
  return execFileSync('git', ['--no-replace-objects', '--literal-pathspecs', '-C', root, ...args], {
    env: { ...process.env, GIT_NO_LAZY_FETCH: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 32 * 1024 * 1024,
  });
}
const line = (root, ...args) =>
  git(root, ...args)
    .toString()
    .trim();
function identity(root) {
  insist(
    realpathSync(line(root, 'rev-parse', '--show-toplevel')) === realpathSync(root),
    'Expected repository root'
  );
  let origin;
  try {
    origin = line(root, 'remote', 'get-url', 'origin');
  } catch {
    /* local only */
  }
  const github = origin?.match(
    /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?$/iu
  );
  if (github) return 'github.com/' + github[1].toLowerCase();
  // Keep other remote addresses and local paths out of persistent views.
  return 'local:' + hash(realpathSync(root));
}

function collect(root, scope, commit) {
  const listing = commit
    ? git(root, 'ls-tree', '-rz', commit, '--', ...scope.include)
    : git(root, 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...scope.include);
  const files = new Map();
  for (const entry of new TextDecoder('utf-8', { fatal: true }).decode(listing).split('\0').filter(Boolean)) {
    const sep = commit ? entry.indexOf('\t') : -1;
    const path = entry.slice(sep + 1);
    if (!covers(scope, path)) continue;
    safePath(path);
    if (commit) {
      const [mode, type, oid] = entry.slice(0, sep).split(' ');
      insist(type === 'blob' && /^100(644|755)$/.test(mode), 'Expected regular Git file');
      files.set(path, git(root, 'cat-file', 'blob', oid));
    } else {
      let file = root;
      for (const part of path.split('/')) {
        file = resolve(file, part);
        const stat = lstatSync(file, { throwIfNoEntry: false });
        if (!stat) break;
        insist(!stat.isSymbolicLink(), 'Cannot follow symlink');
        if (file === resolve(root, path)) {
          insist(stat.isFile(), 'Expected regular source file');
          files.set(path, readFileSync(file));
        }
      }
    }
  }
  return files;
}
const inventory = (files) => [...files.keys()].sort().map((path) => ({ path, sha256: hash(files.get(path)) }));

function isJsonSpec(path, text) {
  if (/\.json$/iu.test(path)) return true;
  // Extensionless specs may be JSON or ordinary prose with markup such as {attribute}.
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === 'object';
  } catch {
    return false;
  }
}

function verifyLocations(model, scope, files) {
  for (const claim of model.claims.filter((c) => c.scope === scope.id))
    for (const r of claim.sources) {
      insist(files.has(r.path), 'Missing source of ' + claim.id);
      const text = new TextDecoder('utf-8', { fatal: true }).decode(files.get(r.path));
      const lines = text.replace(/\r?\n$/u, '').split(/\r?\n/u);
      insist(text.length && (r.end ?? r.line) <= lines.length, 'Missing lines for ' + claim.id);
      if (r.anchor)
        insist(
          lines
            .slice(r.line - 1, r.end ?? r.line)
            .join('\n')
            .includes(r.anchor),
          'Missing anchor for ' + claim.id
        );
      if (r.role === 'spec' && !r.spec_ref)
        insist(!isJsonSpec(r.path, text), 'JSON spec requires a spec_ref for ' + claim.id);
      if (r.spec_ref) {
        const doc = JSON.parse(text);
        insist(doc.artifact_type === undefined || doc.artifact_type === 'spec', 'Wrong artifact type for spec ' + claim.id);
        const ref = r.spec_ref;
        const matches = doc.items?.filter(
          (item) =>
            (item.spec_ref?.artifact_id ?? doc.artifact_id) === ref.artifact_id &&
            (item.spec_ref?.item_id ?? item.item_id) === ref.item_id
        );
        insist(matches?.length === 1, 'Missing or conflicting spec item for ' + claim.id);
        const item = matches[0];
        insist(
          (item.spec_ref ? same(item.spec_ref, ref) : doc.revision === ref.observed_revision) &&
            (item.item_id === undefined || item.item_id === ref.item_id) &&
            (doc.artifact_id === undefined || doc.artifact_id === ref.artifact_id) &&
            (doc.revision === undefined || doc.revision === ref.observed_revision),
          'Different spec revision for ' + claim.id
        );
        if (claim.kind === 'intended' && ['Verified', 'Supported'].includes(claim.status)) {
          const statuses = [item.status, doc.status].filter((v) => v !== undefined);
          insist(
            (!item.spec_ref || item.status === 'accepted') &&
              statuses.length &&
              statuses.every((s) => s === 'accepted'),
            'Unconfirmed spec for ' + claim.id
          );
        }
      }
    }
}

function fingerprint(model, scope, snapshot) {
  const { id, include, exclude, boundary } = scope;
  const { commit, tree, mode, files } = snapshot;
  return hash(
    canonical({
      repository: model.repository,
      project: model.project,
      profile: model.profile,
      generator,
      id,
      include,
      exclude,
      boundary,
      commit,
      tree,
      mode,
      files,
    })
  );
}

function checkScope(model, root, s) {
  try {
    const b = s.snapshot;
    if (!b) return { id: s.id, state: 'unknown', reason: 'unbound' };
    insist(
      b.generator === generator && fingerprint(model, s, b) === b.fingerprint,
      'Scope or fingerprint changed'
    );
    insist(line(root, 'rev-parse', b.commit + '^{tree}') === b.tree, 'Tree mismatch');
    const files = collect(root, s);
    const current = inventory(files);
    if (!same(current, b.files)) {
      const before = new Map(b.files.map((f) => [f.path, f.sha256]));
      const after = new Map(current.map((f) => [f.path, f.sha256]));
      const paths = [...new Set([...before.keys(), ...after.keys()])]
        .filter((p) => before.get(p) !== after.get(p))
        .sort();
      return { id: s.id, state: 'stale', paths };
    }
    insist(line(root, 'cat-file', '-t', b.commit) === 'commit', 'Invalid commit object');
    if (b.mode === 'commit')
      insist(same(inventory(collect(root, s, b.commit)), current), 'Commit binding mismatch');
    verifyLocations(model, s, files);
    return { id: s.id, state: 'current' };
  } catch (error) {
    return { id: s.id, state: 'stale', reason: error.code ? 'Cannot confirm source' : error.message };
  }
}

export function inspect(model, root, { path } = {}) {
  validate(model);
  insist(identity(root) === model.repository, 'Different repository or unbound model');
  if (path) safePath(path);
  const scopes = ordered(model.scopes).filter((s) => !path || covers(s, path));
  if (!scopes.length) return [{ state: 'out-of-scope' }];
  return scopes.map((s) => {
    const result = checkScope(model, root, s);
    if (path && result.state === 'current' && !s.snapshot.files.some((f) => inside(f.path, path))) {
      return { id: s.id, state: 'out-of-scope' };
    }
    return result;
  });
}

export function bind(input, root) {
  validate(input);
  const model = structuredClone(input);
  const repository = identity(root);
  insist(!model.repository || model.repository === repository, 'Different repository');
  model.repository = repository;
  const commit = line(root, 'rev-parse', 'HEAD');
  const tree = line(root, 'rev-parse', commit + '^{tree}');
  for (const s of model.scopes) {
    if (s.snapshot) {
      insist(
        checkScope(model, root, s).state === 'current',
        'Review stale scope before removing its snapshot: ' + s.id
      );
      continue;
    }
    const files = collect(root, s);
    insist(files.size, 'Empty scope: ' + s.id);
    verifyLocations(model, s, files);
    const rows = inventory(files);
    const mode = same(rows, inventory(collect(root, s, commit))) ? 'commit' : 'worktree';
    s.snapshot = { commit, tree, mode, generator, generated_at: new Date().toISOString(), files: rows };
    s.snapshot.fingerprint = fingerprint(model, s, s.snapshot);
  }
  validate(model);
  return model;
}

// Only the comparison copy sees renames. Both original graphs must resolve on their own.
function align(before, after, pairs) {
  insist(Array.isArray(pairs), 'Expected an array of renames');
  if (!pairs.length) return before;
  const names = Object.fromEntries(tables.map((table) => [table, new Map()]));
  const targets = new Set();
  for (const pair of pairs) {
    const { table, from, to, reason } = pair ?? {};
    insist(tables.includes(table) && typeof reason === 'string' && reason.trim() &&
      Object.keys(pair).every((k) => ['table', 'from', 'to', 'reason'].includes(k)), 'Invalid rename');
    const old = before[table].find((row) => row.id === from);
    const current = after[table].find((row) => row.id === to);
    insist(old && current && old.type === current.type &&
      !before[table].some((row) => row.id === to) && !after[table].some((row) => row.id === from) &&
      !names[table].has(from) && !targets.has(to), 'Rename requires a unique removal and addition of the same kind');
    names[table].set(from, to);
    targets.add(to);
  }
  const copy = structuredClone(before);
  const mapped = (table, id) => names[table].get(id) ?? id;
  for (const table of tables) for (const row of copy[table]) {
    const id = mapped(table, row.id);
    if (table === 'scopes' && id !== row.id && row.snapshot &&
        row.snapshot.fingerprint === fingerprint(before, row, row.snapshot)) {
      // The scope ID participates in a binding. Compare the other inputs without
      // hiding any invalid fingerprint or a change of revision, generator or files.
      row.snapshot.fingerprint = fingerprint(before, { ...row, id }, row.snapshot);
    }
    row.id = id;
  }
  for (const c of copy.claims) c.scope = mapped('scopes', c.scope);
  for (const e of copy.elements) {
    e.claim = mapped('claims', e.claim);
    if (e.parent) e.parent = mapped('elements', e.parent);
  }
  for (const r of copy.relationships) {
    r.claim = mapped('claims', r.claim);
    r.from = mapped('elements', r.from);
    r.to = mapped('elements', r.to);
  }
  for (const s of copy.scenarios) {
    s.claim = mapped('claims', s.claim);
    s.path = s.path.map((id) => mapped('relationships', id));
  }
  for (const c of copy.comparisons) {
    c.scenario = mapped('scenarios', c.scenario);
    for (const key of ['actual', 'intended', 'execution']) if (c[key]) c[key] = mapped('claims', c[key]);
    if (c.proposed) c.proposed = c.proposed.map((id) => mapped('claims', id));
  }
  return copy;
}

export function compare(a, b, renames = []) {
  validate(a);
  validate(b);
  insist(a.project === b.project && a.repository === b.repository, 'Different project or repository');
  a = align(a, b, renames);
  const metadata = ['title', 'purpose', 'profile', 'language', 'unknowns'].filter(
    (key) => !same(a[key], b[key])
  );
  // Reading order is visible in the generated views. Ignore insertions and deletions here.
  for (const key of tables) {
    const before = new Set(a[key].map((row) => row.id));
    const after = new Set(b[key].map((row) => row.id));
    if (!same([...before].filter((id) => after.has(id)), [...after].filter((id) => before.has(id))))
      metadata.push(key + '.order');
  }
  return {
    metadata,
    renamed: renames,
    ...Object.fromEntries(
      tables.map((key) => {
        const rows = (m) =>
          new Map(
            m[key].map((row) => {
              const copy = structuredClone(row);
              if (copy.snapshot) delete copy.snapshot.generated_at;
              return [row.id, copy];
            })
          );
        const before = rows(a),
          after = rows(b);
        return [
          key,
          {
            added: [...after.keys()].filter((k) => !before.has(k)).sort(),
            removed: [...before.keys()].filter((k) => !after.has(k)).sort(),
            changed: [...after.keys()]
              .filter((k) => before.has(k) && !same(before.get(k), after.get(k)))
              .sort(),
          },
        ];
      })
    ),
  };
}

function main() {
  const {
    values,
    positionals: [command, input, other, ...extra],
  } = parseArgs({
    allowPositionals: true,
    options: { repo: { type: 'string', default: process.cwd() }, path: { type: 'string' }, renames: { type: 'string' } },
  });
  const pair = ['diff', 'guide'].includes(command);
  insist(
    ['check', 'bind', 'render', 'diff', 'guide'].includes(command) &&
      input &&
      !!other === pair &&
      !extra.length &&
      (!values.path || command === 'check') &&
      (values.renames === undefined || command === 'diff'),
    'Usage: architecture-model.mjs bind|check|render|diff|guide MODEL [OTHER] [--repo ROOT] [check --path PATH] [diff --renames FILE]'
  );
  const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
  const model = read(input),
    root = realpathSync(values.repo);
  validate(model);
  const selfPath = relative(root, realpathSync(input));
  insist(!model.scopes.some((s) => covers(s, selfPath)), 'Exclude the model itself from source inputs');
  if (command === 'bind') return bind(model, root);
  if (command === 'diff') return compare(model, read(other), values.renames === undefined ? [] : read(values.renames));
  const state = inspect(model, root, { path: values.path });
  if (state.some((s) => s.state !== 'current')) process.exitCode = 1;
  if (command === 'check') return state;
  if (command === 'render') return markdown(model, state);
  insist(!process.exitCode, 'Guide needs current sources');
  return projectGuide(model, read(other));
}

if (process.argv[1] && realpathSync(process.argv[1]) === self) {
  try {
    const result = main();
    process.stdout.write(typeof result === 'string' ? result : JSON.stringify(result, null, 2) + '\n');
  } catch (error) {
    console.error(
      error.code || error instanceof SyntaxError ? 'Could not read model or repository inputs.' : error.message
    );
    process.exitCode = 1;
  }
}
