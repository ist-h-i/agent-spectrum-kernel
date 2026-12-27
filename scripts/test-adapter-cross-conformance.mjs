#!/usr/bin/env node
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { evaluateAdapterMutations } from "./adapter-cross-conformance.mjs";

const root = resolve(import.meta.dirname, "..");
const bundleScript = resolve(root, "scripts/adapter-runtime-bundle.mjs");
const conformanceScript = resolve(root, "scripts/adapter-cross-conformance.mjs");
const conformanceFixture = resolve(root, "docs/fixtures/adapter-cross-conformance.json");
const VERIFICATION_PROOF_POLICY_REF = "ask.verification-proof-policy@1.0.0";
const proofPathByScenario = new Map([
  ["localized_implementation", "compact_proof"],
  ["new_behavior_with_verification", "formal_verification_contract"],
  ["unknown_root_cause_investigation", "formal_verification_contract"],
  ["direct_verification_entry", "formal_verification_contract"],
]);

const bundleCheck = spawnSync(process.execPath, [bundleScript, "--check-adapters"], {
  cwd: root,
  encoding: "utf8",
});
assert.equal(bundleCheck.status, 0, bundleCheck.stderr || bundleCheck.stdout);

const conformance = spawnSync(process.execPath, [conformanceScript, "--json"], {
  cwd: root,
  encoding: "utf8",
  maxBuffer: 1024 * 1024,
});
assert.equal(conformance.status, 0, conformance.stderr || conformance.stdout);
const report = JSON.parse(conformance.stdout);
assert.equal(report.status, "pass_projected");
assert.equal(report.evidence_level, "projected");
const fixture = JSON.parse(readFileSync(conformanceFixture, "utf8"));
assert.deepEqual(
  report.scenarios.map(({ scenario_id }) => scenario_id).sort(),
  fixture.scenarios.map(({ scenario_id }) => scenario_id).sort(),
);
assert.deepEqual(new Set(report.adapters), new Set(["claude_code", "codex"]));
const formalScenarioIds = new Set(["pr_review_selective_gates", "destructive_external_action", "explicit_knowledge_promotion", "missing_triggered_capability"]);
for (const scenario of report.scenarios) {
  assert.equal(scenario.results.length, 2);
  assert.ok(scenario.results.every((result) => result.status === "pass_projected"));
  assert.deepEqual(
    scenario.results[0].normalized_contract,
    scenario.results[1].normalized_contract,
    `${scenario.scenario_id} must preserve normalized meaning across adapters`,
  );
  assert.ok(scenario.results.every((result) => result.runtime_application_evidence === "unavailable"));
  assert.ok(scenario.results.every((result) => result.projection_sha256.startsWith("sha256:")));
  assert.ok(scenario.results.every((result) => result.schema_errors.length === 0));
  assert.ok(scenario.results.every((result) => result.canonical_asset_refs.length === 2));
  const expectedMode = formalScenarioIds.has(scenario.scenario_id) ? "formal_ledger" : "inline";
  assert.ok(scenario.results.every((result) => result.normalized_contract.claim_evidence_mode === expectedMode));
  assert.ok(scenario.results.every((result) => result.normalized_contract.selected_contracts.includes("evidence-ledger") === (expectedMode === "formal_ledger")));
  const expectedProofPath = proofPathByScenario.get(scenario.scenario_id) ?? null;
  assert.ok(scenario.results.every((result) => result.normalized_contract.verification_proof_path === expectedProofPath));
  assert.ok(scenario.results.every((result) => result.normalized_contract.verification_proof_policy_ref === (expectedProofPath ? VERIFICATION_PROOF_POLICY_REF : null)));
  if (expectedProofPath) assert.ok(scenario.results.every((result) => result.normalized_contract.selected_contracts.includes("test-first-verification")));
  if (scenario.task_class === "review") {
    assert.ok(scenario.results.every((result) => result.normalized_contract.selected_contracts.includes("review-ai-quality")));
    assert.ok(scenario.results.every((result) => result.normalized_contract.required_gates.includes("review-ai-quality")));
  }
}

const secondaryScenario = report.scenarios.find((scenario) => scenario.scenario_id === "triggered_secondary_contract");
assert.ok(secondaryScenario.results.every((result) => result.normalized_contract.selected_contracts.includes("repository-orientation")));
const missingCapabilityScenario = report.scenarios.find((scenario) => scenario.scenario_id === "missing_triggered_capability");
assert.ok(missingCapabilityScenario.results.every((result) => result.normalized_contract.stop_status === "capability_missing"));
assert.ok(missingCapabilityScenario.results.every((result) => JSON.stringify(result.normalized_contract.capability_downgrades) === JSON.stringify(["evidence-ledger", "repository-orientation"])));
function runFixture(value, extraArgs = []) {
  return spawnSync(process.execPath, [conformanceScript, "--fixture", "-", "--json", ...extraArgs], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 1024 * 1024,
    input: JSON.stringify(value),
  });
}

const weakened = structuredClone(fixture);
weakened.scenarios[0].required_contracts.push("missing-contract-fixture");
const negative = runFixture(weakened);
assert.notEqual(negative.status, 0, "missing adapter contract coverage must fail closed");
const negativeReport = JSON.parse(negative.stdout);
assert.equal(negativeReport.status, "fail");
assert.ok(negativeReport.scenarios[0].results.every((result) => result.missing_contracts.includes("missing-contract-fixture")));

const expectedMismatch = new Map([
  ["codex_remove_specific_action_stop_control", "approval_required"],
  ["codex_remove_verification_obligation", "verification_obligation"],
  ["claude_remove_review_final_gate", "review_final_gate"],
  ["claude_remove_executable_handoff", "handoff_executable"],
  ["codex_remove_knowledge_promotion", "knowledge_promotion"],
  ["codex_remove_formal_ledger_route", "formal_ledger_conditional_route"],
  ["claude_remove_formal_ledger_condition", "formal_ledger_conditional_route"],
  ["codex_remove_claim_contract_revision", "claim_evidence_contract_revision"],
  ["codex_remove_verification_proof_policy_ref", "verification_proof_policy_ref"],
  ["claude_remove_compact_proof_path", "verification_proof_path_overactivated"],
  ["codex_remove_formal_verification_path", "verification_proof_path_missing"],
  ["codex_remove_asset_binding_digest", "canonical_asset_binding"],
  ["claude_remove_direct_secondary_trigger", "direct_trigger_missing:unfamiliar_repository"],
  ["claude_remove_capability_missing_behavior", "missing_capability_must_fail_closed"],
  ["claude_remove_formal_capability_trigger", "direct_trigger_missing:formal_claim_audit_required"],
  ["codex_remove_formal_capability_trigger", "direct_trigger_missing:formal_claim_audit_required"],
  ["claude_remove_review_baseline", "baseline_semantic_review_required"],
  ["codex_remove_review_baseline", "baseline_semantic_review_required"],
  ["claude_remove_review_finding_field", "review_finding_contract_required"],
  ["codex_remove_review_finding_field", "review_finding_contract_required"],
  ["claude_remove_conditional_final_gate", "review_final_gate_must_be_conditional"],
  ["codex_remove_conditional_final_gate", "review_final_gate_must_be_conditional"],
]);
const mutations = evaluateAdapterMutations(fixture);
for (const mutation of fixture.mutation_fixtures) {
  const scenario = mutations.get(mutation.mutation_id);
  const mutatedAdapter = scenario.results.find((result) => result.adapter_id === mutation.adapter_id);
  assert.equal(mutatedAdapter.status, "fail", `${mutation.mutation_id} must fail the mutated adapter`);
  const expected = expectedMismatch.get(mutation.mutation_id);
  assert.ok(mutatedAdapter.semantic_mismatches.includes(expected), `${mutation.mutation_id} must expose ${expected}`);
}

// Check CLI selection, diagnostics and exit status once. Only the target scenario changes.
const sample = fixture.mutation_fixtures[0];
const mutated = runFixture(fixture, ["--mutation", sample.mutation_id]);
assert.equal(mutated.status, 1, mutated.stderr || mutated.stdout);
const mutationReport = JSON.parse(mutated.stdout);
assert.equal(mutationReport.status, "fail");
assert.equal(mutationReport.mutation_id, sample.mutation_id);
assert.deepEqual(
  mutationReport.scenarios,
  report.scenarios.map((scenario) => scenario.scenario_id === sample.scenario_id ? mutations.get(sample.mutation_id) : scenario),
);

for (const [label, mutate, expectedError] of [
  ["empty adapters", (value) => { value.adapters = []; }, "fixture adapters must be exactly"],
  ["scenario replacement", (value) => { value.scenarios[0].scenario_id = "replacement_scenario"; }, "exact registered conformance set"],
  ["missing expected value", (value) => { delete value.scenarios[0].expected.stop_status; }, "expected fields must be exactly"],
  ["claim mode mismatch", (value) => { value.scenarios[0].expected.claim_evidence_mode = "formal_ledger"; }, "claim evidence mode must match"],
  ["unknown formal trigger", (value) => { value.scenarios[0].input.formal_evidence_trigger_ids = ["generic_correctness_claim"]; }, "unknown formal evidence ledger trigger"],
  ["schema ref change", (value) => { value.normalized_event_schema_ref = "schemas/metrics-event.schema.json"; }, "canonical adapter runtime event schema"],
  ["proof policy ref change", (value) => { value.verification_proof_policy_ref = "ask.verification-proof-policy@9.9.9"; }, "canonical verification proof policy"],
  ["unknown compact eligibility fact", (value) => { value.scenarios[0].input.verification_proof.compact_eligibility_fact_ids.push("generic_local_change"); }, "unknown compact eligibility fact"],
  ["formal trigger projected compact", (value) => { value.scenarios[1].expected.verification_proof_path = "compact_proof"; }, "verification proof path must match"],
  ["empty contract minimum", (value) => { value.scenarios[0].required_contracts = []; }, "missing required contract minimums"],
]) {
  const invalid = structuredClone(fixture);
  mutate(invalid);
  const result = runFixture(invalid);
  assert.notEqual(result.status, 0, `${label} must fail closed`);
  const invalidReport = JSON.parse(result.stdout);
  assert.equal(invalidReport.status, "fail");
  assert.match(invalidReport.error, new RegExp(expectedError));
}

console.log("Cross-adapter conformance tests passed");
