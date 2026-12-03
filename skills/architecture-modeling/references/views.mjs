// All reader-facing projections share one set of claims and one set of gap rules.
const byId = (rows, id) => rows.find((row) => row.id === id);
const levels = { person: 'C1', system: 'C1', container: 'C2', component: 'C3' };
const established = (c) => ['Verified', 'Supported'].includes(c?.status);

// Bind the same placement or run only once across edges, results and comparisons.
export function deploymentEnvironments(model, extraComparison) {
  const environments = new Map();
  const edges = new Map(model.relationships.map((edge) => [edge.id, edge]));
  const deployments = model.relationships.filter((edge) => edge.kind === 'deployment');
  const unused = new Set(deployments.map((edge) => edge.id));
  const scoped = new Set(deployments.map((edge) => edge.claim));
  for (const claim of model.claims) if (claim.kind === 'observed-execution') scoped.add(claim.id);
  const record = (id, environment) => {
    if (!environment || !scoped.has(id)) return;
    if (environments.has(id) && environments.get(id) !== environment)
      throw new Error('Use separate deployment claims for different environments: ' + id);
    environments.set(id, environment);
  };
  const scenarios = new Map();
  for (const scenario of model.scenarios) {
    const { environment } = scenario;
    scenarios.set(scenario.id, environment);
    record(scenario.claim, environment);
    for (const id of scenario.path) {
      const edge = edges.get(id);
      if (edge?.kind === 'deployment') {
        if (!environment) throw new Error('Missing deployment environment for ' + id);
        unused.delete(id);
      }
      record(edge?.claim, environment);
    }
  }
  if (unused.size) throw new Error('Missing deployment environment for ' + [...unused].join(', '));
  const comparisons = extraComparison ? [...model.comparisons, extraComparison] : model.comparisons;
  for (const row of comparisons) {
    const environment = scenarios.get(row.scenario);
    for (const id of [row.actual, row.execution, row.intended, ...(row.proposed ?? [])]) record(id, environment);
  }
  return environments;
}

export function differences(model, row) {
  deploymentEnvironments(model, row);
  return comparisonGaps(model, row);
}

function comparisonGaps(model, row) {
  const [intent, actual, run] = [row.intended, row.actual, row.execution].map((id) => byId(model.claims, id));
  const gaps = new Set(row.gap ? [row.gap] : []);
  if (!established(intent)) gaps.add('unresolved-authority');
  if (!established(actual) && row.gap !== 'missing-implementation') gaps.add('unknown');
  if (established(intent)) {
    for (const fact of [actual, run].filter(established)) {
      if (intent.outcome && fact.outcome && fact.outcome !== intent.outcome) gaps.add('unexpected-behavior');
    }
  }
  if (!established(run)) gaps.add('missing-verification');
  return [...gaps];
}

const gapLabels = (ja) =>
  ja
    ? {
        'missing-implementation': '未実装',
        'unexpected-behavior': '期待と異なる動作',
        'outdated-model-or-doc': 'モデル・文書が古い',
        'missing-verification': '実行による確認が不足',
        'unresolved-authority': '判断の根拠が未確定',
        unknown: '不明',
      }
    : {};

export function projectGuide(model, guide) {
  deploymentEnvironments(model);
  if (model.scopes.some((s) => s.snapshot?.mode !== 'commit'))
    throw new Error('No worktree paths in a committed guide');
  if (model.scopes.some((s) => s.snapshot.commit !== guide.revision))
    throw new Error('Guide revision does not match source');
  if (guide.githubRepository && model.repository !== 'github.com/' + guide.githubRepository.toLowerCase())
    throw new Error('Guide repository does not match source');
  const ja = guide.language === 'ja';
  const labels = gapLabels(ja);
  const describeIntent = (row) => {
    const intent = byId(model.claims, row.intended);
    if (!intent) return ja ? '未確定' : 'Unknown';
    const ref = intent.sources.find((r) => r.spec_ref)?.spec_ref;
    const item = ref ? [ref.artifact_id + '@' + ref.observed_revision + '#' + ref.item_id] : [];
    return [intent.status, ...item, intent.summary].join(' · ');
  };
  const describeGap = (row) => {
    const gaps = comparisonGaps(model, row).map((g) => labels[g] ?? g);
    return gaps.length ? gaps.join(' / ') + ' · ' + row.owner + ' → ' + row.next : '';
  };
  const elements = model.elements.map((e) => {
    const c = byId(model.claims, e.claim);
    if (c.kind !== 'actual' || !established(c))
      throw new Error('Use a current static view, keep proposals in design-preview');
    const links = e.links ?? [];
    for (const link of links) {
      const node = guide.flows[link.flow]?.visual?.nodes?.find((n) => n.id === link.node);
      if (!node?.refs.some((r) => r.side === 'target')) throw new Error('Missing target node for ' + e.id);
    }
    // Display the promise at the owning element, not every participant on its path.
    const rows = model.comparisons.filter((row) => row.actual === e.claim);
    const spec = rows.map(describeIntent).join(' ');
    const gap = rows.map(describeGap).filter(Boolean).join(' ');
    const sources = rows.length ? rows.flatMap((r) => [r.intended, r.actual, r.execution]) : [e.claim];
    const evidence = [...new Set(sources.filter(Boolean))]
      .map((id) => byId(model.claims, id))
      .flatMap((claim) =>
        claim.sources.map((r) => ({
          label: claim.authority + ' · ' + claim.status + ' · ' + r.role,
          path: r.path,
          startLine: r.line,
          ...(r.end ? { endLine: r.end } : {}),
        }))
      );
    return {
      id: e.id,
      level: levels[e.type],
      label: e.name,
      responsibility: e.responsibility,
      ...(e.parent ? { parent: e.parent } : {}),
      ...(spec ? { spec } : {}),
      ...(gap ? { gap } : {}),
      ...(evidence.length ? { evidence } : {}),
      links,
    };
  });
  if (!elements.some((e) => e.links.length)) throw new Error('No mapped steps');
  // A missing implementation has no component to host its comparison.
  const unknowns = new Set([...(guide.unknowns ?? []), ...model.unknowns]);
  for (const row of model.comparisons) {
    if (model.elements.some((e) => row.actual === e.claim)) continue;
    const scenario = byId(model.scenarios, row.scenario);
    const actual = byId(model.claims, row.actual);
    unknowns.add(
      [
        scenario.title,
        ja ? '担当する構成要素は未特定' : 'No mapped component',
        describeIntent(row),
        actual && actual.status + ' · ' + actual.summary,
        describeGap(row) || row.owner + ' → ' + row.next,
        ja ? '根拠はモデルの Markdown 版を参照してください。' : 'See the Markdown view for evidence.',
      ]
        .filter(Boolean)
        .join(' · ')
    );
  }
  return { ...guide, unknowns: [...unknowns], structure: { revision: guide.revision, elements } };
}

const escape = (s) =>
  String(s)
    .replace(/[\r\n]+/g, ' ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/[\\`*_[\]|]/g, '\\$&');
const chars = (path) =>
  path
    .split('/')
    .map((p) => encodeURIComponent(p).replaceAll('(', '%28').replaceAll(')', '%29'))
    .join('/');
function source(model, s, r) {
  const snap = s.snapshot;
  const label = escape(r.role + ' · ' + r.path + '#L' + r.line + (r.end ? '-L' + r.end : ''));
  const spec = r.spec_ref;
  const item = spec ? ' · ' + escape(spec.artifact_id + '@' + spec.observed_revision + '#' + spec.item_id) : '';
  if (snap?.mode === 'commit' && /^github\.com\/[\w.-]+\/[\w.-]+$/u.test(model.repository)) {
    return (
      '[' +
      label +
      '](https://' +
      model.repository +
      '/blob/' +
      snap.commit +
      '/' +
      chars(r.path) +
      '#L' +
      r.line +
      (r.end ? '-L' + r.end : '') +
      ')' +
      item
    );
  }
  return label + item;
}

export function markdown(model, state) {
  const environments = deploymentEnvironments(model);
  const ja = model.language === 'ja';
  const t = (jaText, enText) => (ja ? jaText : enText);
  const out = ['# ' + escape(model.title), '', escape(model.purpose), ''];
  const section = (title) => out.push('', '## ' + title, '');
  const claim = (id) => byId(model.claims, id);
  const element = (id) => byId(model.elements, id);
  const fresh = (id) => byId(state, claim(id).scope)?.state === 'current';
  const label = (id) => escape(element(id).name);
  const refs = (ids) =>
    [...new Set(ids)]
      .map((id) => '[' + escape(claim(id).kind) + ' · ' + escape(claim(id).status) + '](#claim-' + id + ')')
      .join(' / ');
  const warning = (ids) => (ids.every(fresh) ? '' : t('**要再確認** ', '**Recheck sources** '));
  const kind = ja
    ? {
        intended: '仕様・要求',
        actual: 'コードから読める動作',
        proposed: '提案・未承認',
        'observed-execution': '実行記録',
      }
    : {
        intended: 'Intended',
        actual: 'Static implementation',
        proposed: 'Proposal, not approved',
        'observed-execution': 'Observed run',
      };
  const gapText = gapLabels(ja);
  if (state.some((s) => s.state !== 'current'))
    out.push(
      t(
        '> 失効した範囲の説明は過去の記録です。現在のコードと契約を直接確認してください。',
        '> Stale sections describe a past view. Inspect current code and contracts directly.'
      ),
      ''
    );
  out.push(t('対象', 'Scope') + ' · ' + escape(model.project) + ' / ' + escape(model.profile));
  for (const s of model.scopes) {
    const snap = s.snapshot;
    out.push(
      '- ' +
        escape(s.boundary) +
        ' — ' +
        (byId(state, s.id)?.state ?? 'unknown') +
        ' · ' +
        (snap ? snap.mode + ' `' + (snap.mode === 'commit' ? snap.commit : snap.fingerprint) + '`' : '—')
    );
  }
  section(t('誰が何を担うか', 'Responsibilities'));
  for (const level of ['C1', 'C2', 'C3']) {
    const rows = model.elements.filter((e) => levels[e.type] === level);
    if (!rows.length) continue;
    out.push(
      '### ' +
        {
          C1: t('利用者とシステム', 'People and systems'),
          C2: t('アプリケーションとデータストア', 'Applications and stores'),
          C3: t('内部の役割', 'Components'),
        }[level],
      ''
    );
    for (const e of rows) {
      const ids = [e.claim, ...(e.parent ? [element(e.parent).claim] : [])];
      out.push(
        '- ' +
          warning(ids) +
          '**' +
          label(e.id) +
          '**' +
          (e.parent ? ' (' + label(e.parent) + ')' : '') +
          ' — ' +
          escape(e.responsibility) +
          ' ' +
          refs([e.claim])
      );
      const details = [e.technology, e.contract, e.owner, e.state].filter(Boolean);
      if (details.length) out.push('  - ' + details.map(escape).join(' · '));
    }
    out.push('');
  }
  section(t('関係と処理の向き', 'Directed relationships'));
  out.push(
    t(
      '矢印は左から右への利用、呼び出し、依存、データの移動を示します。',
      'Read each edge from its source to its target. The label identifies the interaction.'
    ),
    ''
  );
  const relationship = (r, environment = '') => {
    const ids = [r.claim, element(r.from).claim, element(r.to).claim];
    out.push(
      '- ' +
        warning(ids) +
        (environment ? escape(environment) + ' · ' : '') +
        label(r.from) +
        ' → ' +
        label(r.to) +
        ' — ' +
        escape(r.meaning) +
        ' (' +
        escape(r.kind) +
        (r.technology ? ' · ' + escape(r.technology) : '') +
        ') ' +
        refs([r.claim])
    );
  };
  for (const r of model.relationships) if (r.kind !== 'deployment') relationship(r);
  const deployments = model.relationships.filter((r) => r.kind === 'deployment');
  if (deployments.length) {
    section(t('環境ごとの配置', 'Deployment by environment'));
    out.push(t('設定から分かる配置と、実行記録で確認した配置を区別します。',
      'Configuration describes placement. Only an observed run confirms it.'), '');
    for (const r of deployments) relationship(r, environments.get(r.claim));
  }
  for (const s of model.scenarios) {
    section(escape(s.title));
    const edges = s.path.map((id) => byId(model.relationships, id));
    const ids = [s.claim, ...edges.flatMap((r) => [r.claim, element(r.from).claim, element(r.to).claim])];
    out.push(
      warning(ids) + [s.environment, s.condition, s.input].filter(Boolean).map(escape).join(' · '),
      '',
      [edges[0].from, ...edges.map((r) => r.to)].map(label).join(' → '),
      '',
      escape(s.result) + ' ' + refs([s.claim]),
      ''
    );
    for (const row of model.comparisons.filter((r) => r.scenario === s.id)) {
      const facts = [row.intended, row.actual, ...(row.proposed ?? []), row.execution].filter(Boolean);
      for (const id of facts)
        out.push(
          '- ' + warning([id]) + kind[claim(id).kind] + ' — ' + escape(claim(id).summary) + ' ' + refs([id])
        );
      const gaps = comparisonGaps(model, row);
      if (gaps.length)
        out.push('', warning([...ids, ...facts]) + '**' + gaps.map((g) => gapText[g] ?? g).join(' / ') + '**');
      out.push('', escape(row.owner) + ' → ' + escape(row.next), '');
    }
  }
  if (model.unknowns.length) {
    section(t('分かっていないこと', 'Open questions'));
    out.push(...model.unknowns.map((u) => '- ' + escape(u)));
  }
  section(t('どこで確かめるか', 'Evidence and reverse lookup'));
  for (const c of model.claims) {
    const scope = byId(model.scopes, c.scope);
    const uses = [
      ...model.elements.filter((e) => e.claim === c.id).map((e) => e.name),
      ...model.relationships.filter((r) => r.claim === c.id).map((r) => r.meaning),
      ...model.scenarios
        .filter(
          (s) =>
            s.claim === c.id ||
            model.comparisons.some(
              (r) =>
                r.scenario === s.id && [r.intended, r.actual, r.execution, ...(r.proposed ?? [])].includes(c.id)
            )
        )
        .map((s) => s.title),
    ];
    out.push(
      '<a id="claim-' + c.id + '"></a>',
      '',
      warning([c.id]) +
        '**' +
        escape(c.summary) +
        '** · ' +
        escape(c.authority) +
        ' · ' +
        kind[c.kind] +
        ' / ' +
        c.status,
      ''
    );
    if (uses.length) out.push(uses.map(escape).join(' · '), '');
    for (const r of c.sources) out.push('- ' + source(model, scope, r));
    out.push('');
  }
  return out.join('\n').trimEnd() + '\n';
}
