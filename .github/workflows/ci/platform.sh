# Process lifetime, paths, permissions and OS-specific verification requests.
node --test \
  scripts/test-ask-local-eval.mjs \
  scripts/test-ask-local-codex.mjs \
  scripts/test-ask-local-codex-time-budget.mjs
node --test \
  scripts/test-ask-user-comparison-prepare.mjs \
  scripts/test-ask-user-comparison.mjs \
  scripts/test-ask-user-comparison-unattended.mjs \
  scripts/test-codex-output-observer.mjs \
  scripts/test-ask-user-comparison-public-sandbox.mjs
node --experimental-test-module-mocks --test \
  scripts/test-ask-review-archive-v2-scope.mjs \
  scripts/test-ask-personal-evolution-cli.mjs
node --test scripts/test-ask-personal-evolution-source-reviewer.mjs
node --test scripts/test-ask-primary-performance-execution.mjs scripts/test-ask-primary-performance-lifetime.mjs
node --test scripts/test-ask-synthetic-json-pilot.mjs
node --test scripts/test-ask-personal-evolution-codex-generation.mjs

if [[ "$RUNNER_OS" == Linux ]]; then
  node --test scripts/test-ask-user-comparison-single-shot.mjs scripts/test-ask-user-comparison-logs.mjs
  node --test scripts/test-kernel-principles.mjs scripts/test-kernel-principles-v2-metadata-contract.mjs
fi
