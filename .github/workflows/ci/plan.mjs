import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

// Use a narrow plan only for known inputs. Each row names the consumers that
// need more than the repository-wide contract checks. Overlapping rows add up.
const adapters = ['repository', 'installation', 'package', 'environment', 'instructions', 'platform'];
const personal = ['personal', 'personal-cli', 'catalog', 'platform'];
const primary = ['primary', 'scoring', 'benchmark', 'execution', 'evolution', ...personal];
const rules = [
  [/^README\.md$/, ['repository']],
  [/^(?:README\.ja|CHANGELOG|docs\/(?:architecture\/|adr\/)?[^/]+)\.md$/, []],
  [/^docs\/(?:adapter-|execution-envelope|verification-proof|review-finding|validation-report)/, ['repository', 'installation', 'instructions']],
  [/^docs\/personal-evolution-bridge\.md$/, ['personal']],
  [/^docs\/prompt-successor-/, ['successor']],
  [/^(?:docs\/(?:npm-|engineering-experiments|adoption-setup|ai\/)|package\.json$|bin\/|LICENSE$|scripts\/(?:ask-package-|build-npm-package|finding-intake|semantic-id))/, ['package']],
  [/^(?:AGENTS\.md$|CUSTOM_INSTRUCTIONS\.md$|manifest\.json$|adapters\/|skills\/|docs\/fixtures\/(?:ui-ux-design\/|adapter-|verification-proof-policy))/, adapters],
  [/^scripts\/(?:adapter-|install|update-adapter|fixed-entry|claude-fixed-|claude-plugin-|codex-|ask-(?:setup|doctor|sensors)|skill-)/, [...adapters, 'personal', 'verification']],
  // Historical Full imports the current Claude installer and helpers with
  // pinned versions of skill-assets, installer-lifecycle and fixed-entry-profile.
  [/^scripts\/(?:install-claude-adapter|claude-fixed-entry-profile|ask-setup-inputs)\.mjs$/, ['core']],
  [/^scripts\/(?:validate-repo|review-|claim-evidence|epic-admission)/, ['repository', 'installation', 'instructions']],
  [/^schemas\/adoption-plan\.schema\.json$/, adapters],
  [/^scripts\/(?:verification-|context-|execution-envelope|session-checkpoint)/, ['verification', 'repository', 'installation', 'package']],
  [/^(?:scripts\/(?:instruction-|environment-|supervised-|retained-|practical-|claude-native-|evaluation-task-|seal-evaluation-)|benchmarks\/(?:challenge-candidates|task-revisions)\/)/, ['environment', 'instructions', 'package']],
  [/^scripts\/(?:evolution-loop|asset-registry|portfolio-manager)/, ['evolution', 'environment', 'instructions', 'package', ...personal]],
  [/^scripts\/(?:ask-personal-|personal-prompt-|target-snapshot-)/, [...personal, 'evolution', 'environment', 'package']],
  [/^(?:products\/|scripts\/(?:ask-core-|generate-ask-core-|prepare-historical-|ask-local-|local-codex-))/, ['core', 'primary', 'package', ...personal]],
  [/^scripts\/(?:ask-user-comparison|ask-comparison-|ask-synthetic-|kernel-principles)/, ['core', 'instructions', 'package', ...primary]],
  [/^scripts\/(?:ask-primary-|generate-ask-primary-|ask-review-|ask-saved-|ask-rule-batch|ask-pragmatic-)/, [...primary, 'instructions', 'package']],
  [/^(?:benchmarks\/|scripts\/(?:ask-benchmark|prompt-v2-|prompt-successor-))/, ['fixtures', 'core', 'successor', 'instructions', 'package', ...primary]],
];
const all = [...new Set(['contracts', ...rules.flatMap(([, suites]) => suites)])];
// Supplement the domain rules with direct consumers in other suites. Include
// subprocess calls as well as imports, and follow test helpers that wrap them.
const commands = all.map(suite => {
  const source = suite === 'package'
    ? JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url))).scripts['test:package']
    : readFileSync(new URL(`./${suite}.sh`, import.meta.url), 'utf8');
  const entries = source.split(/\s+/).filter(word => /^(?:scripts\/)?[\w.-]+\.(?:mjs|py)$/.test(word));
  const direct = new Set(entries.map(word => word.replace(/^scripts\//, '')));
  // Both dual-OS scripts put their Linux-only commands in a trailing block.
  const common = source.split('if [[ "$RUNNER_OS" == Linux ]]; then')[0];
  const inputs = new Set(direct);
  const assets = new Set();
  for (const name of inputs) {
    if (!direct.has(name) && !name.startsWith('test-')) continue;
    const file = new URL(`../../../scripts/${name}`, import.meta.url);
    if (!existsSync(file)) continue;
    const body = readFileSync(file, 'utf8');
    // A document can be a test input, e.g. the public readiness reports.
    if (direct.has(name)) {
      for (const [, path] of body.matchAll(/["']((?:docs|benchmarks|products|schemas)\/[\w./-]+)["']/g)) assets.add(path);
    }
    const refs = body.matchAll(/["'](?:\.\/|scripts\/)?([\w.-]+\.mjs)["']/g);
    for (const [, script] of refs) inputs.add(script);
  }
  return { suite, direct, inputs, assets, common };
});

// These workflows have their own PR triggers. Only count tests named on
// execution lines, never helpers that appear solely in a path filter.
const standalone = new Set(['ceiling-public-fixtures', 'issue291-measured', 'validate-calibration-input-package']
  .flatMap(workflow => readFileSync(new URL(`../${workflow}.yml`, import.meta.url), 'utf8')
    .split('\n').filter(line => line.includes('node --test ')).flatMap(line => line.trim().split(/\s+/))));

// Domain overlap can select the Linux suite for shared logic. Reserve the
// second OS for its actual inputs and process, checkout and adapter boundaries.
const macInputs = {
  platform: /^scripts\/(?:ask-(?:benchmark-(?:execution|stable-file|atomic-publication)|user-comparison|comparison-|local-|personal-evolution-(?:cli|codex-|source-reviewer)|primary-performance-|synthetic-)|codex-|install|adapter-|fixed-entry|update-adapter|claude-|skill-|ask-(?:setup|doctor|sensors))/,
  core: /^(?:products\/|scripts\/(?:ask-benchmark-(?:execution|stable-file|atomic-publication)|ask-core-|generate-ask-core-|prepare-historical-|ask-local-|local-codex-|ask-user-comparison|ask-comparison-|install-claude-adapter|claude-fixed-entry-profile|ask-setup-inputs))/,
};
const matrix = (suites, paths = []) => suites.flatMap(suite => {
  const native = macInputs[suite];
  if (!native) return [{ suite, os: 'ubuntu-24.04' }];
  const owner = commands.find(group => group.suite === suite);
  const mac = !paths.length || paths.some(path => {
    const script = /^scripts\/([\w.-]+\.mjs)$/.exec(path)?.[1];
    if (owner.direct.has(script)) return owner.common.includes(path);
    return native.test(path) || owner.assets.has(path) || owner.inputs.has(script);
  });
  const os = mac ? ['ubuntu-24.04', 'macos-15'] : ['ubuntu-24.04'];
  return os.map(os => ({ suite, os }));
});

export function selectSuites(paths) {
  if (!paths.length) return matrix(all);
  const selected = new Set(['contracts']);
  for (const path of paths) {
    const script = /^scripts\/([\w.-]+\.(?:mjs|py))$/.exec(path)?.[1];
    for (const { suite, inputs, assets } of commands) {
      if (inputs.has(script) || assets.has(path)) selected.add(suite);
    }
    if (script?.startsWith('test-')) {
      if (!standalone.has(path) && !commands.some(({ direct }) => direct.has(script))) return matrix(all);
      continue;
    }
    const matches = rules.filter(([pattern]) => pattern.test(path));
    if (!matches.length) return matrix(all);
    for (const [, suites] of matches) for (const suite of suites) selected.add(suite);
  }
  return matrix([...selected], paths);
}

export function changedPathsForPullRequest({ base, head, cwd = process.cwd() }) {
  if (![base, head].every(sha => /^[a-f0-9]{40}$/.test(sha))) return [];
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
  try {
    // Compare the actual merge tree with its first parent. A rename must cover
    // both the old and the new consumer, including changes from a stale branch.
    if (git('show', '-s', '--format=%P', 'HEAD').trim() !== `${base} ${head}`) return [];
    const diff = git('diff', '--no-renames', '--name-only', '-z', base, 'HEAD', '--');
    if (!diff.endsWith('\0') || /[\x01-\x1f\x7f\ufffd]/.test(diff)) return [];
    return diff.slice(0, -1).split('\0');
  } catch (error) {
    console.warn('Unable to determine the PR changes, running all suites.', error.message);
    return [];
  }
}

export function planForPullRequest(options) {
  return selectSuites(changedPathsForPullRequest(options));
}

export function eventPaths() {
  if (process.env.GITHUB_EVENT_NAME !== 'pull_request') return [];
  try {
    const { pull_request: pr } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
    return changedPathsForPullRequest({ base: pr?.base?.sha, head: pr?.head?.sha });
  } catch (error) {
    console.warn('Unable to read the PR event, running all suites.', error.message);
    return [];
  }
}

// Narrow expensive per-task work only for changes entirely inside task roots.
export function changedFixtureIds(paths = eventPaths()) {
  const ids = paths.map(path => /^benchmarks\/fixtures\/checkpoint-b2\/([\w-]+)\//.exec(path)?.[1]);
  return ids.every(Boolean) ? [...new Set(ids)] : [];
}

if (import.meta.main) {
  const jobs = selectSuites(eventPaths());
  console.log(jobs);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `matrix=${JSON.stringify({ include: jobs })}\n`);
}
