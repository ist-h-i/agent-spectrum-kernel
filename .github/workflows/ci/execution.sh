# The runner and normalization tests create their own isolated run directories.
node scripts/test-ask-benchmark-execution.mjs
node scripts/test-ask-benchmark-admission-propagation.mjs
node scripts/test-ask-benchmark-command-evidence.mjs
node --test scripts/test-ask-benchmark-runtime-observation.mjs
node scripts/test-ask-benchmark-normalized-results.mjs
node --test scripts/test-ask-benchmark-terminal-inventory-order.mjs
