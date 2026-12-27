node scripts/test-ask-benchmark-portfolio-catalog.mjs
node scripts/test-ask-benchmark-portfolio-policy.mjs
node scripts/test-ask-benchmark-design-admission.mjs
node scripts/test-ask-benchmark-design-review.mjs
node scripts/test-ask-benchmark-admission-decision.mjs
git fetch --no-tags origin e51eeddf5e5675660205e7f70bcdba202b57e77c
git fetch --no-tags origin 277d5d7bca619bb7dca17190aa4f9f99bfbbe23a
node scripts/test-ask-benchmark-admitted-fixture-invariance.mjs
node scripts/test-ask-benchmark.mjs
node scripts/test-ask-benchmark-execution.mjs
node scripts/test-ask-benchmark-admission-propagation.mjs
node scripts/test-ask-benchmark-command-evidence.mjs
node --test scripts/test-ask-benchmark-runtime-observation.mjs
node scripts/test-ask-benchmark-normalized-results.mjs
node --test scripts/test-ask-benchmark-terminal-inventory-order.mjs
node scripts/test-ask-benchmark-evaluator-boundary.mjs
node scripts/test-ask-benchmark-prompt-v2.mjs
node scripts/test-prompt-v2-preregistration-samples.mjs
node scripts/prompt-v2-preregistration-samples.mjs --check
