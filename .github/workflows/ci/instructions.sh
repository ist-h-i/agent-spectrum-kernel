node --test scripts/test-practical-ordinary-review-case.mjs
node --experimental-test-module-mocks --test \
  scripts/test-practical-isolated-grade-continuation.mjs \
  scripts/test-practical-isolated-grade-lifecycle.mjs
node --test \
  scripts/test-instruction-asset-package.mjs \
  scripts/test-instruction-composition.mjs \
  scripts/test-instruction-environment-authoring.mjs
node --experimental-test-module-mocks --test \
  scripts/test-practical-initialization-recovery.mjs \
  scripts/test-instruction-loop-practical-runtime.mjs \
  scripts/test-practical-codex-adapter.mjs \
  scripts/test-practical-assessment-shape-repair.mjs \
  scripts/test-practical-grade-supplement.mjs \
  scripts/test-practical-retained-grade-report.mjs \
  scripts/test-practical-saved-command-observation.mjs \
  scripts/test-practical-reporting-policy.mjs \
  scripts/test-practical-primary-grading.mjs \
  scripts/test-practical-reporting-grader.mjs
node --experimental-test-module-mocks --test \
  scripts/test-instruction-loop-native-bindings.mjs \
  scripts/test-full-source-validation.mjs \
  scripts/test-instruction-loop-source-application.mjs \
  scripts/test-instruction-loop-reference-report.mjs \
  scripts/test-instruction-loop-native-host.mjs \
  scripts/test-instruction-loop-native-input-bound.mjs \
  scripts/test-instruction-loop-native-public-inputs.mjs \
  scripts/test-instruction-loop-fixed-scoring.mjs \
  scripts/test-instruction-loop-reference-scoring-runtime.mjs \
  scripts/test-instruction-loop-host-scoring.mjs \
  scripts/test-instruction-loop-failed-preparation.mjs \
  scripts/test-instruction-loop-retained-authoring.mjs \
  scripts/test-instruction-loop-grade-response.mjs \
  scripts/test-instruction-loop-artifact-bounds.mjs \
  scripts/test-instruction-loop-source-binding.mjs
node --experimental-test-module-mocks --test \
  scripts/test-instruction-loop-reference-evidence.mjs \
  scripts/test-instruction-loop-reference-preparation.mjs
node --experimental-test-module-mocks --test \
  scripts/test-practical-challenge-worker.mjs \
  scripts/test-challenge-evaluation.mjs \
  scripts/test-instruction-loop-measured-adoption.mjs \
  scripts/test-instruction-loop-version-recovery.mjs
python3 -B scripts/test-instruction-loop-native-prepare.py
