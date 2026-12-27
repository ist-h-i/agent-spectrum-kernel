node scripts/test-verification-evidence.mjs
node scripts/test-verification-scoped-reuse.mjs
node --test scripts/test-context-rollover.mjs
node --test \
  scripts/test-verification-reuse-measurement-core.mjs \
  scripts/test-verification-reuse-false-blocking.mjs \
  scripts/test-verification-decision-core.mjs
node --test scripts/test-verification-reuse-measurement.mjs
node --test scripts/test-verification-reuse-completion.mjs
