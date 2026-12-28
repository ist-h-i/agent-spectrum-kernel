# Each row belongs to one task. A shared update or an uncertain diff exercises
# every task. The literal filenames are also the suite planner's entry points.
node --input-type=module <<'NODE'
import { execFileSync } from 'node:child_process';
import { changedFixtureIds } from './.github/workflows/ci/plan.mjs';

const checks = `
mn-build-option-update               scripts/test-ask-benchmark-mn-build-option-update.mjs
mn-schema-field-alignment            --test scripts/test-ask-benchmark-mn-schema-field-source.mjs
mn-frontend-default-fix              --test scripts/test-ask-benchmark-mn-frontend-default-source.mjs
pf-api-pagination-behavior           --test scripts/test-ask-benchmark-pf-api-pagination-source.mjs
pf-frontend-async-state              --test scripts/test-ask-benchmark-pf-frontend-async-source.mjs
pf-ci-cache-flake                    --test scripts/test-ask-benchmark-pf-ci-cache-source.mjs
pf-api-pagination-behavior           --test scripts/test-ask-benchmark-prepare-capability.mjs
pf-api-pagination-behavior           scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-pf-api-pagination.mjs
pf-frontend-async-state              scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-pf-frontend-async.mjs
pf-ci-cache-flake                    scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-pf-ci-cache.mjs
mn-schema-field-alignment            scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mn-schema-field-alignment.mjs
mn-frontend-default-fix              scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mn-frontend-default-fix.mjs
mn-doc-config-correction             scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mn-doc-config-correction.mjs
mn-focused-regression-test           scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mn-focused-regression-test.mjs
mp-ci-evidence-gap                   scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-ci-evidence-gap.mjs
mp-accessibility-interaction-review  scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-accessibility-interaction-review.mjs
mp-data-migration-handoff            scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-data-migration-handoff.mjs
mp-frontend-state-review             scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-frontend-state-review.mjs
mp-iac-rollback-design               scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-iac-rollback-design.mjs
mp-performance-investigation         scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-performance-investigation.mjs
mp-ci-evidence-gap                   scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-ci-evidence-gap-review-archive.mjs
mp-accessibility-interaction-review  scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-accessibility-interaction-review-review-archive.mjs
mp-data-migration-handoff            scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-data-migration-handoff-review-archive.mjs
mp-frontend-state-review             scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-frontend-state-review-archive.mjs
mp-iac-rollback-design               scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-iac-rollback-design-review-archive.mjs
mp-performance-investigation         scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-performance-investigation-review-archive.mjs
`.trim().split('\n').map(line => line.split(/\s+/));

const ids = changedFixtureIds();
// The mutation and archive tests borrow examples across these tasks.
const shared = new Set(['mn-build-option-update', 'mn-doc-config-correction', 'mp-iac-rollback-design', 'mp-performance-investigation']);
const narrow = ids.length && ids.every(id => !shared.has(id) && checks.some(([owner]) => id === owner));
const selected = narrow ? checks.filter(([owner]) => ids.includes(owner)) : checks;
if (selected.some(([, script]) => script === 'scripts/test-frozen-evaluator-fixture.mjs')) {
  // Exact declared sources, including the pre-squash snapshot outside main history.
  execFileSync('git', ['fetch', '--no-tags', 'origin',
    'a762daf43bdfe254c6ecd6e0b49f3cef78d0e9ec',
    '88359c4b4d12210180063e9bfb5d08b7edad90f3',
    '2c498d974681f8b5092759386f39abd7601e4fb4',
    'b290feb25cc1aa2fe3b04bebbd001558cc7846e1',
    '58ef346cf552b3977244a7b1d29055abead8461b',
  ], { stdio: 'inherit' });
}
for (const [, ...args] of selected) execFileSync('node', args, { stdio: 'inherit' });
NODE
