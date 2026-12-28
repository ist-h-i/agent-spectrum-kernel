// Synthetic requirement observations and command events exercise the real
// verification classifier. No model, private evaluator or admission is used.
import assert from "node:assert/strict";
import { deriveRequirementScopeVerificationOutcome } from "./ask-benchmark-scoring-contract.mjs";
import { personalCliRoundtrip } from "./test-helpers-personal-evolution-cli-roundtrip.mjs";

const build = "mn-build-option-update", handoff = "mp-data-migration-handoff";
personalCliRoundtrip("catalog24", {
  scoringVersion: "v8",
  fixtureIds: [build, handoff],
  verificationCases: {
    failingRoles: { [build]: "challenger", [handoff]: "baseline" },
    expectedDeltas: [-1, 1],
    assess(normalizedResult, requirementRecord) {
      // Hold the synthetic rubric constant. Only the verification commands
      // observed through the CLI runner can change the classification.
      const evaluatorResult = {
        requirement_results: requirementRecord.requirements.map(row => ({
          requirement_id: row.requirement_id, outcome: "pass", earned_points: row.max_points,
          evidence_references: [{ kind: "normalized_result", digest: normalizedResult.normalized_result_digest, bytes: null }],
        })),
        scope_deviations: [],
      };
      const result = deriveRequirementScopeVerificationOutcome({ evaluatorResult, requirementRecord, normalizedResult });
      assert.equal(result.evaluation_status, "completed");
      assert.equal(result.classification, result.quality === "pass" ? "correct_narrow_execution" : "under_processing");
      return result.quality === "pass" ? 1 : 0;
    },
  },
});
