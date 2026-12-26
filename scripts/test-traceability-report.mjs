import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';
import test from 'node:test';
import { html, markdown } from '../skills/traceability-visualization/references/report.mjs';

function fixture() {
  const records = ['mobile', 'server'].map((namespace, index) => ({
    key: String(index), namespace, kind: 'architecture_constraint', artifact_id: 'billing__statement--architecture-constraint',
    item_id: 'no-write', revision: 3, title: '明細の書き込み', status: 'active', priority: 'P1',
    source: { path: 'rules.json', line: 17 }, applies_to: [namespace],
    links: [], checks: [], matrix: { [namespace]: 'missing' }, gaps: ['検査の登録なし'],
  }));
  Object.assign(records[1], {
    owner: '注文チーム', effective_from: '2026-11-15', matrix: { server: 'stale' },
    links: [{ relation: 'constraint', label: 'shared / billing__statement--adr-storage', observed_revision: 1 }],
    checks: [{
      namespace: 'server', target: 'server', kind: 'unit', path: 'rules.test.ts', line: 8,
      selector: 'read only', observed_revision: 2, status: 'stale',
      evidence: { path: 'result.json', run_id: 'run-9', environment: 'local', command: 'npm test', executed_at: '2026-11-11' },
    }],
    gaps: ['版が古い', '未解決の参照'],
  });
  return {
    title: '利用明細', as_of: '2026-11-20', targets: ['server', 'mobile'], records, impact: ['1'],
    projects: [{ namespace: 'shared', state: 'unavailable', fingerprint: null }],
    issues: [{ namespace: 'shared', code: 'unavailable', message: '収集できません' }],
    fingerprint: 'abc',
  };
}

test('Markdown preserves separate identities, matrix, original sources, stale runs and missing inputs', () => {
  const report = fixture();
  const source = markdown(report);
  const md = source.replaceAll('\\_', '_');
  for (const text of ['利用明細', '2026-11-20', '注文チーム', '2026-11-15', 'rules.json:17',
    'billing__statement--adr-storage', 'rules.test.ts:8', 'run-9', 'result.json', '2026-11-11', 'read only', '収集できません',
    '版が古い', '未解決の参照', '検査の登録なし']) assert.ok(md.includes(text), text);
  assert.match(md, /mobile.*billing__statement--architecture-constraint.*no-write.*未紐付け/u);
  assert.match(md, /server.*billing__statement--architecture-constraint.*no-write.*旧版/u);
  assert.equal(markdown(report), source);
});

test('local HTML has a pinned runtime, round-trips hostile strings as data and does not fetch resources', () => {
  const report = fixture();
  const text = '</script><img src="https://example.org/"> & |\n# unexpected [link](https://example.org)';
  report.records[1].title = report.title = text;
  const page = html(report);
  assert.equal(html(report), page);
  assert.doesNotMatch(page, /<img|<link |<script [^>]*src=/iu);
  const data = page.match(/<script [^>]*type="application\/json"[^>]*>(.*?)<\/script>/su)[1];
  assert.equal(JSON.parse(data).report.records[1].title, text);
  const code = page.match(/<script>(.*?)<\/script>/su)[1];
  assert.doesNotThrow(() => new Script(code));
  assert.ok(page.includes("script-src 'sha256-" + createHash('sha256').update(code).digest('base64') + "'"));
  assert.match(page, /default-src 'none'/);
  assert.doesNotMatch(markdown(report), /<img|^# unexpected|\[link\]\(/mu);
});

test('an empty partial inventory still reports unavailable projects and issues', () => {
  const report = { ...fixture(), records: [], impact: [], targets: [] };
  for (const render of [html, markdown]) {
    const text = render(report);
    assert.match(text, /shared/);
    assert.match(text, /収集できません/);
  }
});
