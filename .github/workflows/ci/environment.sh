node --test \
  scripts/test-instruction-loop-component-runtime.mjs \
  scripts/test-instruction-loop-component-recovery.mjs \
  scripts/test-instruction-loop-receiving.mjs \
  scripts/test-instruction-loop-operation.mjs \
  scripts/test-instruction-loop-operation-resume.mjs \
  scripts/test-instruction-loop-normal-chain.mjs \
  scripts/test-instruction-loop-operator-cli.mjs \
  scripts/test-instruction-loop-provider-preflight.mjs \
  scripts/test-instruction-loop-host-authoring.mjs
node --test \
  scripts/test-instruction-environment.mjs \
  scripts/test-skill-usage-evidence.mjs \
  scripts/test-environment-evolution.mjs \
  scripts/test-environment-target.mjs \
  scripts/test-environment-materialization.mjs \
  scripts/test-instruction-environment-compiler.mjs \
  scripts/test-environment-membership-adoption.mjs \
  scripts/test-environment-owner-transfer.mjs \
  scripts/test-environment-runtime-contract.mjs \
  scripts/test-claude-native-runtime.mjs
node --experimental-test-module-mocks --test \
  scripts/test-environment-evaluation.mjs \
  scripts/test-environment-saved-results.mjs
node --experimental-test-module-mocks --test \
  scripts/test-retained-instruction-bridge.mjs \
  scripts/test-supervised-instruction-loop.mjs \
  scripts/test-instruction-loop-result-discard.mjs \
  scripts/test-instruction-loop-generation-worker.mjs
