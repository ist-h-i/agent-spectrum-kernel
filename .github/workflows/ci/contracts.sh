node scripts/validate-repo.mjs
if ! node scripts/adapter-runtime-bundle.mjs --check; then
  node scripts/adapter-runtime-bundle.mjs > "$RUNNER_TEMP/ask-expected-runtime-bundle.json"
  diff -u docs/fixtures/adapter-runtime-bundle.json "$RUNNER_TEMP/ask-expected-runtime-bundle.json"
  exit 1
fi

node scripts/test-ask-autonomous-development.mjs
node --test scripts/test-codex-metrics-collector.mjs
node --test scripts/test-codex-chat-metrics.mjs scripts/test-codex-chat-hooks.mjs
node --test scripts/test-quote-reissue-decision-trace.mjs
node --test scripts/test-scenario-visual-review.mjs
node scripts/test-session-checkpoint.mjs
node scripts/test-review-route.mjs
node scripts/test-execution-envelope-record.mjs
node scripts/test-json-schema-validation.mjs
node scripts/test-codex-risk-approval.mjs
node scripts/test-review-decision-matrix.mjs
node scripts/test-claim-evidence-status.mjs
node scripts/test-skill-effectiveness-outcome.mjs
node --test scripts/test-sufficient-change-scope-fixtures.mjs
node scripts/test-verification-proof-policy.mjs
node scripts/test-epic-admission-work-package-plan.mjs
node scripts/test-content-addressed-store.mjs
