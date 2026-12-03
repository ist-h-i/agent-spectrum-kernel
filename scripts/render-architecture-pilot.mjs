// Reuse the historical scene only after comparing each quoted range against the pilot revision.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inspect, projectGuide } from '../skills/architecture-modeling/references/architecture-model.mjs';
import { renderGuide } from '../skills/code-visualization/references/render-guide.mjs';

const root = resolve(import.meta.dirname, '..');
const json = (path) => JSON.parse(readFileSync(resolve(root, path), 'utf8'));
const model = json('docs/architecture/model.json');
const example = json('skills/code-visualization/references/examples/skill-assets.json');
const [output, ...extra] = process.argv.slice(2);
if (!output?.endsWith('.html') || extra.length) throw new Error('Provide one new .html output path');
if (inspect(model, root).some((s) => s.state !== 'current')) throw new Error('Recheck stale pilot sources first');
const revision = model.scopes[0].snapshot.commit;
function excerpt(commit, { path, startLine, endLine }) {
  const text = execFileSync('git', ['--no-replace-objects', 'show', commit + ':' + path], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, GIT_NO_LAZY_FETCH: '1' },
  });
  return text
    .split('\n')
    .slice(startLine - 1, endLine)
    .join('\n');
}
for (const step of example.flows[0].steps)
  for (const source of step.evidence) {
    if (excerpt(example.revision, source) !== excerpt(revision, source))
      throw new Error('Recheck guide evidence: ' + source.path);
  }
const guide = projectGuide(model, {
  ...example,
  revision,
  scope: '導入計画の作成と配布ファイルの選別。図で再生するのはファイル収集の部分です。',
  unknowns: model.unknowns,
  title: '導入するファイルの選び方',
  purpose: 'スキル直下の個人メモは対象外です。参照資料を読み取れない場合は、一覧を返す前に処理を止めます。',
});
writeFileSync(output, renderGuide(guide, { repositoryRoot: root }), { flag: 'wx', mode: 0o600 });
