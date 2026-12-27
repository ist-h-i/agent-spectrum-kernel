# The real source-drift regression below needs PFci's exact public base.
git fetch --no-tags origin a06e96f8a493b0ae70d3910c73c644b0da13fa25
node --test \
  scripts/test-ask-benchmark-source-session.mjs \
  scripts/test-successor-process-state.test.mjs \
  scripts/test-frozen-evaluator-fixture.test.mjs
node --test \
  scripts/test-ask-benchmark-calibration-source.mjs \
  scripts/test-ask-benchmark-prompt-successor.mjs \
  scripts/test-ask-benchmark-prompt-successor-delivery.mjs \
  scripts/test-ask-benchmark-prompt-successor-native.mjs \
  scripts/test-ask-benchmark-prompt-successor-report.mjs \
  scripts/test-ask-benchmark-prompt-successor-scoring-inputs.mjs
node --test \
  scripts/test-ask-benchmark-prompt-successor-integration.mjs \
  scripts/test-ask-benchmark-successor-input-snapshot.mjs \
  scripts/test-ask-benchmark-evaluator-root-manifest.mjs
node --test scripts/test-ask-benchmark-prompt-successor-input-guards.mjs
node --test scripts/test-ask-benchmark-prompt-successor-scoring-contract.mjs
