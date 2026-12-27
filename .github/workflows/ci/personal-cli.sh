node --experimental-test-module-mocks --test \
  scripts/test-ask-personal-evolution-cli-catalog24.mjs \
  scripts/test-ask-personal-evolution-cli-recovery.mjs \
  scripts/test-ask-personal-evolution-unattended-policy.mjs \
  scripts/test-ask-personal-evolution-unattended.mjs \
  scripts/test-ask-personal-evolution-rejection.mjs
node --experimental-test-module-mocks --test scripts/test-ask-personal-evolution-primary-loop.mjs
