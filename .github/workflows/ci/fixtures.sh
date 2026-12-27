node scripts/test-ask-benchmark-mn-build-option-update.mjs
node --test scripts/test-ask-benchmark-mn-schema-field-source.mjs
node --test scripts/test-ask-benchmark-mn-frontend-default-source.mjs
node --test \
  scripts/test-ask-benchmark-pf-api-pagination-source.mjs \
  scripts/test-ask-benchmark-pf-frontend-async-source.mjs \
  scripts/test-ask-benchmark-pf-ci-cache-source.mjs
# Exact declared evaluator sources; no current-runtime/admission claim.
git fetch --no-tags origin a762daf43bdfe254c6ecd6e0b49f3cef78d0e9ec
git fetch --no-tags origin 88359c4b4d12210180063e9bfb5d08b7edad90f3
node --test scripts/test-ask-benchmark-prepare-capability.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-pf-api-pagination.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-pf-frontend-async.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-pf-ci-cache.mjs
# The fixture pins the public pre-squash source, outside main ancestry.
git fetch --no-tags origin 2c498d974681f8b5092759386f39abd7601e4fb4
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mn-schema-field-alignment.mjs
git fetch --no-tags origin b290feb25cc1aa2fe3b04bebbd001558cc7846e1
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mn-frontend-default-fix.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mn-doc-config-correction.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mn-focused-regression-test.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-ci-evidence-gap.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-accessibility-interaction-review.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-data-migration-handoff.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-frontend-state-review.mjs
git fetch --no-tags origin 58ef346cf552b3977244a7b1d29055abead8461b
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-iac-rollback-design.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-performance-investigation.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-ci-evidence-gap-review-archive.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-accessibility-interaction-review-review-archive.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-data-migration-handoff-review-archive.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-frontend-state-review-archive.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-iac-rollback-design-review-archive.mjs
node scripts/test-frozen-evaluator-fixture.mjs test-ask-benchmark-mp-performance-investigation-review-archive.mjs
