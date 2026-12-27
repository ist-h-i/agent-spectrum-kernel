node --test scripts/test-ask-pragmatic-evaluation-report.mjs
node --test scripts/test-ask-primary-evaluation-start.mjs scripts/test-ask-primary-nine-condition-report.mjs
node --test scripts/test-ask-benchmark-pf-performance-probe.mjs
node --test scripts/test-ask-primary-execution-input.mjs
node --test scripts/test-ask-primary-public-runtime-v2.mjs
node --test scripts/test-ask-primary-protocol-catalog-probe.mjs
node --test scripts/test-ask-primary-stderr-diagnostics.mjs
node --test scripts/test-ask-primary-sqlite-startup-diagnostics-v3.mjs
node --test \
  scripts/test-ask-primary-scoring-version.mjs \
  scripts/test-ask-primary-processing-source.mjs \
  scripts/test-ask-primary-resource-authority-writers.mjs \
  scripts/test-ask-primary-runner-async-local-storage.mjs \
  scripts/test-ask-primary-evaluation-private-grading.mjs \
  scripts/test-ask-primary-evaluation-grading.mjs \
  scripts/test-ask-benchmark-frozen-authority-modes.mjs
node --experimental-test-module-mocks --test scripts/test-ask-primary-saved-scoring.mjs
node --test scripts/test-rule-batch-contract-v2.mjs scripts/test-rule-batch-comparison-preparation.mjs
node --test scripts/test-ask-primary-saved-command-capture.mjs
node --test scripts/test-ask-saved-command-body-observation.mjs scripts/test-ask-review-target-requirement.mjs
