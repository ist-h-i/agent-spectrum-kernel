# Immutable Full/Core projections must use the pinned assets in an isolated clone.
node --test scripts/test-historical-full-test-root.mjs
root=$(node scripts/prepare-historical-full-test-root.mjs "$RUNNER_TEMP/ask-historical-full")
cd "$root"
node --test \
  scripts/test-ask-local-full-package.mjs \
  scripts/test-ask-local-three-arm.mjs \
  scripts/test-ask-local-three-arm-qualification.mjs
node --test scripts/test-ask-core-native-preparation.mjs
node --test scripts/test-ask-core-native-receiver.mjs
node --test scripts/test-ask-core-native-boundaries.mjs scripts/test-ask-core-native-connection.mjs
node --test scripts/test-ask-core-capture-producer.mjs

if [[ "$RUNNER_OS" == Linux ]]; then
  node scripts/generate-ask-core-bundle.mjs --check
  node --test scripts/test-ask-core-bundle.mjs
  node scripts/generate-ask-core-grading-schemas.mjs --check
  node scripts/test-ask-benchmark-portfolio-score.mjs --core-grading-only
  node --test scripts/test-ask-core-native-compatibility-provenance.mjs
  node --test scripts/test-ask-core-controller-attribution.mjs scripts/test-ask-core-evaluator-dependency-closure.mjs
fi
