// Structure is navigational. Only an exact, current spec_ref can enter the trace graph.
import { existsSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { keyOf, regularPath } from './decision-input.mjs';
import { core, hash, parseId, safe } from './sources.mjs';

export function selectedSkill(skill, expectedInstall) {
  const surface = basename(resolve(import.meta.dirname, '../../..'));
  const adapter = { '.agents':'codex-', '.claude':'claude-' }[surface] ?? '';
  const file = resolve(core, '.agent-spectrum-kernel', adapter + 'install-state.json');
  if (!adapter && !existsSync(file)) return true;
  try {
    const bytes = readFileSync(regularPath(file));
    if (expectedInstall && hash(bytes) !== expectedInstall) return false;
    const state = JSON.parse(bytes.toString('utf8'));
    return state.install_status === 'installed' && Array.isArray(state.selected_skills)
      && state.selected_skills.includes(skill);
  } catch {
    return false;
  }
}

export async function inspector(expectedInstall) {
  if (!selectedSkill('architecture-modeling',expectedInstall)) return;
  const refs = resolve(import.meta.dirname, '../../architecture-modeling/references');
  regularPath(resolve(refs, 'views.mjs'));
  return (await import(pathToFileURL(regularPath(resolve(refs, 'architecture-model.mjs'))))).inspect;
}

export async function architecture(models, snapshot, query, selected, inspectModel = inspector) {
  const entries = [], checks = [], gaps = new Set();
  const finish = () => ({ entries, gaps:[...gaps], fingerprint:hash(JSON.stringify([checks, [...gaps]])) });
  if (!models.length) return finish();
  const inspect = await inspectModel().catch(() => undefined);
  if (!inspect) {
    gaps.add('c4_capability_missing');
    return finish();
  }
  for (const { namespace, path, model } of models) {
    let states;
    try {
      states = inspect(model, snapshot.roots.get(namespace));
    } catch {
      gaps.add('c4_unavailable');
      continue;
    }
    // inspect reports stale paths. A second edit to an already stale file
    // must also invalidate a continuation, even when that list stays fixed.
    const changed = states.flatMap(s => s.paths ?? []).map(p => {
      try {
        const file = regularPath(resolve(snapshot.roots.get(namespace), safe(p)));
        return [p, hash(readFileSync(file))];
      } catch { return [p, null]; }
    });
    checks.push([namespace, path, states, changed]);
    const freshness = new Map(states.map(s => [s.id, s.state]));
    for (const s of states) if (s.state !== 'current') gaps.add('c4_' + s.state);
    const claims = new Map(model.claims.map(c => [c.id, c]));
    const nodes = new Map();
    for (const table of ['claims','elements','relationships']) {
      for (const [i, row] of model[table].entries()) {
        const claim = table === 'claims' ? row : claims.get(row.claim);
        const specs = claim.sources.filter(s => s.spec_ref)
          .map(s => ({ namespace, kind:'specification', ...s.spec_ref }));
        const current = freshness.get(claim.scope) === 'current' && ['Verified','Supported'].includes(claim.status);
        nodes.set(row.id, { row, claim, specs, current, pointer:'/' + table + '/' + i });
      }
    }
    const permits = via => !query.relations || query.relations.includes(via);
    const up = query.direction !== 'downstream', down = query.direction !== 'upstream';
    const valid = ref => snapshot.rows.get(keyOf(ref))?.revision === ref.observed_revision;
    const hits = new Map();
    for (const [id, node] of nodes) {
      const { domain, subject, kind } = parseId(id);
      const match = (!query.namespace || query.namespace === namespace) && !query.ref
        && (!query.domain || query.domain === domain) && (!query.subject || query.subject === subject)
        && (!query.kind || query.kind === kind)
        && ((!query.path && !query.symbol) || node.claim.sources.some(s =>
          (!query.path || s.path === query.path || path === query.path) && (!query.symbol || s.anchor === query.symbol)))
        && (!query.spec_ref || node.specs.some(r => r.artifact_id === query.spec_ref.artifact_id
          && r.item_id === query.spec_ref.item_id && r.observed_revision === query.spec_ref.observed_revision));
      if (match && query.layer) gaps.add('c4_layer_unknown');
      if (match && !query.layer) hits.set(id, { path:[], reason:'match', current:node.current });
      else if (down && permits('spec')) {
        const from = node.specs.find(r => valid(r) && selected.has(keyOf(r)));
        if (from) hits.set(id, { path:[{ via:'spec', from, to:id }], reason:'spec', current:node.current });
      }
    }

    if (!hits.size) continue;
    if (model.unknowns.length) gaps.add('c4_unknown');
    if (query.view === 'vocabulary') {
      for (const [id,hit] of hits) {
        if (!hit.current) gaps.add('c4_unconfirmed');
        else entries.push({ref:{namespace,kind:parseId(id).kind,artifact_id:id}});
      }
      continue;
    }
    // Follow a hierarchy in one direction at a time. Only seeds can cross a relationship.
    const children = new Map();
    for (const e of model.elements) {
      if (!e.parent) continue;
      if (!children.has(e.parent)) children.set(e.parent, []);
      children.get(e.parent).push(e.id);
    }
    const queue = [...hits];
    function link(from, to, via) {
      const previous = hits.get(from);
      if (!previous) return;
      const current = previous.current && nodes.get(to).current;
      if (hits.has(to) && (hits.get(to).current || !current)) return;
      const hit = { path:[...previous.path, { via, from, to }], reason:via, current };
      hits.set(to, hit);
      // A confirmed route can replace an earlier tentative one. Propagate it
      // through the hierarchy, keeping relationship crossings seed-only.
      if (via !== 'relationship') queue.push([to,hit]);
    }
    const starts = new Set(hits.keys());
    for (const [id, hit] of queue) {
      if (hits.get(id) !== hit) continue;
      const { row } = nodes.get(id);
      if (row.parent && hit.reason !== 'child') {
        if (up && permits('parent')) link(id, row.parent, 'parent');
        else gaps.add('filtered_relation');
      }
      if (down && permits('child') && hit.reason !== 'parent')
        for (const child of children.get(id) ?? []) link(id, child, 'child');
    }
    if (permits('relationship')) {
      for (const edge of model.relationships) {
        if (up && starts.has(edge.from)) link(edge.from, edge.id, 'relationship');
        if (down && starts.has(edge.to)) link(edge.to, edge.id, 'relationship');
        if (up && (starts.has(edge.from) || starts.has(edge.id))) link(edge.id, edge.to, 'relationship');
        if (down && (starts.has(edge.to) || starts.has(edge.id))) link(edge.id, edge.from, 'relationship');
      }
    }
    for (const [id, hit] of hits) {
      const { claim, specs, pointer } = nodes.get(id);
      if (!hit.current) gaps.add('c4_unconfirmed');
      if (specs.some(r => !valid(r))) gaps.add('c4_spec_unresolved');
      if (specs.length && (!up || !permits('spec'))) gaps.add('filtered_relation');
      const refs = up && permits('spec') && hit.current ? specs.filter(valid) : [];
      entries.push({
        ref:{ namespace, kind:parseId(id).kind, artifact_id:id, model:path },
        source:{ path, pointer }, classification:hit.current ? 'background' : 'unknown',
        reason:hit.reason, path:hit.path, claim:claim.id, status:claim.status,
        scope:claim.scope, freshness:freshness.get(claim.scope),
        locations:claim.sources.map(({ role, path, line, end }) => ({ role, path, line, end })),
        ...(refs.length ? { spec_refs:refs } : {}),
      });
    }
  }
  return finish();
}
