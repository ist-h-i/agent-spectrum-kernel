node scripts/test-asset-registry.mjs
node scripts/asset-registry-samples.mjs --check
node scripts/test-portfolio-manager.mjs
node --test scripts/test-portfolio-subscription-policy.mjs
node scripts/portfolio-manager-samples.mjs --check
node scripts/test-evolution-loop.mjs
node scripts/evolution-loop-samples.mjs --check
node scripts/test-ask-benchmark-portfolio-aggregate-result-v2.mjs
node scripts/test-ask-benchmark-portfolio-consumer-report.mjs
node scripts/test-ask-benchmark-portfolio-high-impact-sensitivity.mjs
node scripts/test-evolution-loop-integration.mjs --high-impact-population
node scripts/test-evolution-loop-integration.mjs
node --test scripts/test-ask-task-evidence-profile.mjs
node scripts/test-ask-benchmark-portfolio-score.mjs
node scripts/test-ask-benchmark-portfolio-result-set.mjs
node scripts/test-ask-benchmark-portfolio-repetition-report.mjs
node scripts/test-ask-benchmark-portfolio-paired-comparison-report.mjs
node scripts/test-ask-benchmark-portfolio-aggregate-result.mjs
node scripts/test-ask-benchmark-portfolio-directional-outcome-report.mjs
node scripts/test-ask-benchmark-portfolio-mechanism-scorecard.mjs
node scripts/test-ask-benchmark-portfolio-legacy-calibration-migration.mjs
