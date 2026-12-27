node --test \
  scripts/test-codex-skill-reference-preflight.mjs \
  scripts/test-skill-assets.mjs \
  scripts/test-skill-reference-canonical.mjs \
  scripts/test-ui-ux-adapter-assets.mjs \
  docs/fixtures/ui-ux-design/fixture-state.test.mjs \
  scripts/test-prompt-v2-historical-renderer.mjs
node scripts/test-codex-runner-execution-envelope-conformance.mjs
node scripts/test-ask-setup.mjs
node scripts/test-release-install-recovery.mjs
node --test scripts/test-first-workflow-preparation.mjs
