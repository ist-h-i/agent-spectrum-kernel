#!/usr/bin/env node
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { validateId, validateItem } from "./semantic-id.mjs";
import { ADAPTER_RENDERER_METADATA } from "./adapter-runtime-inventory.mjs";
import { APPROVAL_REQUIRED_SURFACE_IDS, OPERATING_MODES, TASK_CLASSES, findUnsupportedCapabilityClaims } from "./ask-shared.mjs";
import { buildClaudeProjectionPlan } from "./install-claude-adapter.mjs";
import { buildCodexProjectionPlan } from "./install-codex-adapter.mjs";
import { codexCompactProfileCanonicalPaths } from "./codex-runtime-profile.mjs";
import {
  COMPACT_ELIGIBILITY_FACT_IDS,
  FORMAL_VERIFICATION_TRIGGER_IDS,
  PROTECTED_COMPACT_CLAIM_TYPES,
  VERIFICATION_PROOF_PATHS,
  VERIFICATION_PROOF_POLICY_REF,
  renderCompactProofShape,
} from "./verification-proof-policy.mjs";
import { exportAssetRegistryReference, listAssets, verifyAssetRegistry } from "./asset-registry.mjs";
import { listContentAddressedJson, readContentAddressedJson, readJsonFileStrict } from "./content-addressed-store.mjs";
import { verifyEvolutionClosure } from "./evolution-loop.mjs";
import { verifyPromptV2PreregistrationFixture } from "./prompt-v2-preregistration-samples.mjs";
import {
  CORE_IMMUTABLE_CONTRACT_ASSETS,
  CORE_IMMUTABLE_RUNTIME_ASSETS,
  CORE_OWNED_IMMUTABLE_ASSETS,
} from "./installer-lifecycle.mjs";
import { verifyPortfolioLock, verifyPortfolioSelection } from "./portfolio-manager.mjs";
import { validateSkillEffectivenessFixtureCatalog } from "./skill-effectiveness-outcome.mjs";
import { validatePortfolioCatalogArtifacts } from "./ask-benchmark-portfolio-catalog.mjs";
import { validatePortfolioPolicyArtifacts } from "./ask-benchmark-portfolio-policy.mjs";
import { validatePortfolioDesignAdmissionArtifacts } from "./ask-benchmark-design-admission.mjs";
import { validatePortfolioDesignIndependentReview, validatePortfolioDesignReviewedState } from "./ask-benchmark-design-review.mjs";
import {
  projectWorkPackagePlanEntryToLifecycleArtifact,
  validateRepositoryEpicAdmissionWorkPackagePlan,
  validateWorkPackageLifecycleProjection,
} from "./epic-admission-work-package-plan.mjs";

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REQUIRED_SKILL_SIGNALS = [
  { label: "frontmatter name", test: ({ frontmatter }) => frontmatter.has("name") },
  { label: "frontmatter description", test: ({ frontmatter }) => frontmatter.has("description") },
  { label: "h1", test: ({ text }) => /^#\s+\S/m.test(text) },
  { label: "purpose", test: ({ text }) => /^##\s+(Goal|Purpose|Role)\b/m.test(text) },
  { label: "process", test: ({ text }) => /^##\s+(Process|Workflow)\b/m.test(text) },
  { label: "output", test: ({ text }) => /^##\s+(Output|Output Modes|Review Output)\b/m.test(text) },
];

const STALE_PHRASES = [
  { phrase: "15 focused workflows", mode: "contains" },
  { phrase: "code-review-quality", mode: "contains" },
  { phrase: "pending specialized review", mode: "contains" },
  { phrase: "review-output-quality when available", mode: "contains" },
  { phrase: "review-adversarial-risk when available", mode: "contains" },
  { phrase: "review-router -> required gates -> review-final-merge-gate", mode: "contains" },
  { phrase: "controlled-implementation -> test-first-verification", mode: "contains" },
  { phrase: "angular-enterprise", mode: "contains" },
];

const SKILL_COUNT_REFERENCE_PATTERNS = [
  /\b(\d+)\s+skills\b/gi,
  /\bcurrent\s+(\d+)-skill(?:\s+system|\s+baseline)?\b/gi,
  /\b(\d+)\s+focused\s+skills\b/gi,
  /\bBaseline:\s*current\s+(\d+)-skill\b/gi,
  /\bSkills in manifest:\s*(\d+)\b/gi,
  /\bSkill directories:\s*(\d+)\b/gi,
];
const MAINTAINED_SCAN_ROOTS = ["AGENTS.md", "CUSTOM_INSTRUCTIONS.md", "README.md", "docs", "examples", "skills"];
const GENERATED_REPORT_PATH = "docs/validation-report.md";
const ASK_AUTOMATION_WORKFLOW_PATH = ".github/workflows/ask-autonomous-development.yml";
export const APPROVED_ASK_AUTOMATION_ACTION_PINS = Object.freeze({
  "actions/checkout": Object.freeze({ sha: "3d3c42e5aac5ba805825da76410c181273ba90b1", version: "v7.0.1" }),
  "actions/setup-node": Object.freeze({ sha: "820762786026740c76f36085b0efc47a31fe5020", version: "v7.0.0" }),
  "actions/upload-artifact": Object.freeze({ sha: "043fb46d1a93c77aae656e7c1c64a875d1fc6a0a", version: "v7.0.1" }),
  "actions/download-artifact": Object.freeze({ sha: "3e5f45b2cfb9172054b4087a40e8e0b5a5461e7c", version: "v8.0.1" }),
  "openai/codex-action": Object.freeze({ sha: "52fe01ec70a42f454c9d2ebd47598f9fd6893d56", version: "v1.11" }),
});
const REQUIRED_SCHEMA_PATHS = [
  "schemas/metrics-event.schema.json",
  "schemas/execution-envelope.schema.json",
  "schemas/execution-envelope-record.schema.json",
  "schemas/codex-runner-result.schema.json",
  "schemas/codex-review-result.schema.json",
  "schemas/codex-risk-action.schema.json",
  "schemas/codex-risk-approval-request.schema.json",
  "schemas/codex-risk-approval.schema.json",
  "schemas/adapter-runtime-profile.schema.json",
  "schemas/adapter-runtime-evidence.schema.json",
  "schemas/adapter-runtime-event.schema.json",
  "schemas/claim-evidence-status.schema.json",
  "schemas/fixed-entry-profile-registry.json",
  "schemas/verification-proof-policy.schema.json",
  "schemas/review-signal-gate-map.json",
  "schemas/adoption-report.schema.json",
  "schemas/improvement-ledger-entry.schema.json",
  "schemas/domain-rule-ledger-entry.schema.json",
  "schemas/architecture-decision-memory-entry.schema.json",
  "schemas/documentation-knowledge-ledger-entry.schema.json",
  "schemas/engineering-capability-ledger-entry.schema.json",
  "schemas/engineering-pattern-ledger-entry.schema.json",
  "schemas/review-rule-ledger-entry.schema.json",
  "schemas/verification-pattern-ledger-entry.schema.json",
  "schemas/verification-evidence.schema.json",
  "schemas/verification-evidence-transfer.schema.json",
  "schemas/verification-reuse-plan.schema.json",
  "schemas/epic-admission-policy.schema.json",
  "schemas/epic-admission-decision.schema.json",
  "schemas/work-package-plan-validation-context.schema.json",
  "schemas/work-package-plan.schema.json",
  "schemas/repository-snapshot.schema.json",
  "schemas/session-checkpoint.schema.json",
  "schemas/asset-content.schema.json",
  "schemas/asset-record.schema.json",
  "schemas/asset-registry-snapshot.schema.json",
  "schemas/asset-lifecycle-authority-context.schema.json",
  "schemas/portfolio-manifest.schema.json",
  "schemas/portfolio-lock.schema.json",
  "schemas/portfolio-authority-context.schema.json",
  "schemas/portfolio-selection-context.schema.json",
  "schemas/portfolio-selection.schema.json",
  "schemas/evolution-candidate.schema.json",
  "schemas/evolution-experiment.schema.json",
  "schemas/evolution-recommendation.schema.json",
  "schemas/evolution-action-proposal.schema.json",
  "schemas/evolution-human-decision.schema.json",
  "schemas/evolution-application-receipt.schema.json",
  "benchmarks/schemas/prompt-v2-preregistration.schema.json",
  "benchmarks/schemas/prompt-v2-execution-plan.schema.json",
  "benchmarks/schemas/prompt-v2-materialization-manifest.schema.json",
  "benchmarks/schemas/prompt-v2-resume-state.schema.json",
  "benchmarks/schemas/prompt-v2-normalized-result.schema.json",
  "benchmarks/schemas/prompt-v2-comparison-report.schema.json",
];
const REQUIRED_ASSET_REGISTRY_PATHS = [
  "docs/asset-registry-contract.md",
  "docs/adr/0003-asset-registry-authority-boundary.md",
  "docs/fixtures/asset-registry/reference.json",
  "docs/fixtures/asset-registry/store",
  "scripts/content-addressed-store.mjs",
  "scripts/git-revision-source.mjs",
  "scripts/asset-registry.mjs",
  "scripts/asset-registry-samples.mjs",
  "scripts/test-content-addressed-store.mjs",
  "scripts/test-asset-registry.mjs",
];
const ASSET_REGISTRY_REFERENCE_PATH = "docs/fixtures/asset-registry/reference.json";
const ASSET_REGISTRY_STORE_PATH = "docs/fixtures/asset-registry/store";
const REQUIRED_PORTFOLIO_MANAGER_PATHS = [
  "docs/portfolio-manager-contract.md",
  "docs/adr/0004-portfolio-activation-authority-boundary.md",
  "docs/fixtures/portfolio-manager/reference.json",
  "docs/fixtures/portfolio-manager/store",
  "scripts/portfolio-manager.mjs",
  "scripts/portfolio-manager-samples.mjs",
  "scripts/test-portfolio-manager.mjs",
];
const PORTFOLIO_MANAGER_REFERENCE_PATH = "docs/fixtures/portfolio-manager/reference.json";
const PORTFOLIO_MANAGER_STORE_PATH = "docs/fixtures/portfolio-manager/store";
const REQUIRED_EVOLUTION_LOOP_PATHS = [
  "adapters/codex/prompts/skill-verify.md",
  "docs/evolution-loop-contract.md",
  "docs/evolution-loop-sample-prompt-candidate.md",
  "docs/adr/0005-evolution-authority-boundary.md",
  "docs/fixtures/evolution-loop/reference.json",
  "docs/fixtures/evolution-loop/store",
  "scripts/evolution-loop.mjs",
  "scripts/evolution-loop-samples.mjs",
  "scripts/test-evolution-loop.mjs",
  "scripts/test-evolution-loop-integration.mjs",
];
const EVOLUTION_LOOP_REFERENCE_PATH = "docs/fixtures/evolution-loop/reference.json";
const EVOLUTION_LOOP_STORE_PATH = "docs/fixtures/evolution-loop/store";
const PROMPT_V2_PREREGISTRATION_FIXTURE_ROOT = "docs/fixtures/prompt-v2-preregistration";
const REQUIRED_PROMPT_V2_PREREGISTRATION_PATHS = Object.freeze({
  docs: Object.freeze([
    "docs/adr/0011-prompt-v2-result-blind-canary-authority.md",
    "docs/prompt-v2-execution-handoff.md",
    "benchmarks/protocol-prompt-v2.md",
    "benchmarks/prompt-v2-preregistration.json",
    "docs/fixtures/prompt-v2-preregistration/binding.json",
    "docs/fixtures/prompt-v2-preregistration/reference.json",
    "docs/fixtures/prompt-v2-preregistration/rendered/reference.json",
    "docs/fixtures/prompt-v2-preregistration/rendered/claude_code/skill-handoff.md",
    "docs/fixtures/prompt-v2-preregistration/rendered/claude_code/skill-implement.md",
    "docs/fixtures/prompt-v2-preregistration/rendered/claude_code/skill-investigate.md",
    "docs/fixtures/prompt-v2-preregistration/rendered/claude_code/skill-review.md",
    "docs/fixtures/prompt-v2-preregistration/rendered/claude_code/skill-verify.md",
    "docs/fixtures/prompt-v2-preregistration/rendered/codex/skill-handoff.md",
    "docs/fixtures/prompt-v2-preregistration/rendered/codex/skill-implement.md",
    "docs/fixtures/prompt-v2-preregistration/rendered/codex/skill-investigate.md",
    "docs/fixtures/prompt-v2-preregistration/rendered/codex/skill-review.md",
    "docs/fixtures/prompt-v2-preregistration/rendered/codex/skill-verify.md",
  ]),
  schemas: Object.freeze([
    "benchmarks/schemas/prompt-v2-preregistration.schema.json",
    "benchmarks/schemas/prompt-v2-execution-plan.schema.json",
    "benchmarks/schemas/prompt-v2-materialization-manifest.schema.json",
    "benchmarks/schemas/prompt-v2-resume-state.schema.json",
    "benchmarks/schemas/prompt-v2-normalized-result.schema.json",
    "benchmarks/schemas/prompt-v2-comparison-report.schema.json",
  ]),
  adapters: Object.freeze([
    "scripts/ask-benchmark-prompt-v2.mjs",
    "scripts/test-ask-benchmark-prompt-v2.mjs",
    "scripts/prompt-v2-preregistration-samples.mjs",
    "scripts/test-prompt-v2-preregistration-samples.mjs",
  ]),
});
const EXPECTED_SAMPLE_ASSETS = new Map([
  ["ask.skill.test-first-verification", "skill"],
  ["ask.prompt-template.codex.skill-verify", "prompt"],
  ["ask.prompt-policy.compact-controls", "prompt"],
  ["ask.prompt-template.fixed-entry-semantics", "prompt"],
  ["ask.evaluator-reference.mn-build-option-update", "evaluator_reference"],
]);
const EXECUTION_ENVELOPE_DOC_PATH = "docs/execution-envelope-contract.md";
const ADAPTER_RUNTIME_BOUNDARY_CONTRACT_PATH = "docs/adapter-runtime-boundary-contract.md";
const ADAPTER_RUNTIME_PROFILE_SCHEMA_PATH = "schemas/adapter-runtime-profile.schema.json";
const ADAPTER_RUNTIME_PROFILE_FIXTURE_PATH = "docs/fixtures/adapter-runtime-profiles.json";
const ADAPTER_RUNTIME_EVIDENCE_FIXTURE_PATH = "docs/fixtures/adapter-runtime-evidence.json";
const ADAPTER_RUNTIME_EVIDENCE_SCHEMA_PATH = "schemas/adapter-runtime-evidence.schema.json";
const NORMALIZED_EVENT_SCHEMA_REGISTRY_PATH = "schemas/normalized-event-schema-registry.json";
const ADAPTER_RUNTIME_CAPABILITY_IDS = [
  "progressive_instruction_loading",
  "lifecycle_hooks",
  "agent_orchestration",
  "permission_sandbox_enforcement",
  "runtime_asset_load_evidence",
  "programmatic_tool_execution",
  "persistent_resumable_state",
  "local_event_emission",
  "shared_pr_execution",
];
const ADAPTER_RUNTIME_SUPPORT_STATUSES = ["supported", "partial", "unsupported", "unknown"];
const ADAPTER_RUNTIME_EVIDENCE_LEVELS = ["none", "projected", "runtime_detected", "executed", "behavior_verified"];
const ADAPTER_RUNTIME_LIFECYCLE_OPERATIONS = ["install", "update", "rollback", "detach"];
const ADAPTER_RUNTIME_EVIDENCE_KIND_BY_LEVEL = {
  projected: "projection_manifest",
  runtime_detected: "runtime_probe_result",
  executed: "bounded_run_result",
  behavior_verified: "capability_fixture_result",
};
const SHA256_DIGEST_PATTERN = /^sha256:[a-f0-9]{64}$/;
const ADAPTER_RUNTIME_EVIDENCE_LEVEL_BY_KIND = Object.fromEntries(Object.entries(ADAPTER_RUNTIME_EVIDENCE_KIND_BY_LEVEL).map(([level, kind]) => [kind, level]));
const ADAPTER_RUNTIME_VERIFIER_RESULT_CACHE = new Map();
const ADAPTER_RUNTIME_VERIFIER_FIXTURES = new Map([
  [
    "claude-canonical-metrics-collector",
    {
      verifierPath: "scripts/test-claude-metrics-collector.mjs",
      check: ({ root, record }) => {
        const cacheKey = `${root}\0${record.subject_digest}`;
        if (ADAPTER_RUNTIME_VERIFIER_RESULT_CACHE.has(cacheKey)) return ADAPTER_RUNTIME_VERIFIER_RESULT_CACHE.get(cacheKey);
        const result = spawnSync(process.execPath, [resolve(root, "scripts/test-claude-metrics-collector.mjs")], {
          cwd: root,
          encoding: "utf8",
          timeout: 30_000,
        });
        const verdict = result.status === 0 || [
          `exit=${result.status ?? "unknown"}`,
          result.error?.message,
          result.stderr?.trim(),
          result.stdout?.trim(),
        ].filter(Boolean).join("\n");
        ADAPTER_RUNTIME_VERIFIER_RESULT_CACHE.set(cacheKey, verdict);
        return verdict;
      },
    },
  ],
]);
const ADAPTER_RUNTIME_RENDERER_REGISTRY = Object.freeze({
  claude_code: Object.freeze({ ...ADAPTER_RENDERER_METADATA.claude_code, resolvePlan: (profile) => buildClaudeProjectionPlan({ profileName: profile }) }),
  codex: Object.freeze({ ...ADAPTER_RENDERER_METADATA.codex, resolvePlan: (profile) => buildCodexProjectionPlan({ profileName: profile }) }),
});
const LIFECYCLE_ARTIFACT_CONTRACT_PATH = "docs/lifecycle-artifact-contract.md";
const LIFECYCLE_ARTIFACT_FIXTURE_PATH = "docs/fixtures/lifecycle-artifact-chains-v2.json";
const WORK_PACKAGE_PLAN_FIXTURE_PATH = "docs/fixtures/issue-275-slice-1-work-package-plan.json";
const LIFECYCLE_TRACEABILITY_CONTRACT_PATH = "docs/lifecycle-traceability-contract.md";
const LIFECYCLE_TRACEABILITY_FIXTURE_PATH = "docs/fixtures/lifecycle-traceability-chains-v2.json";
const TRACEABILITY_ARTIFACT_ITEM_KINDS = {
  requirement: ["decision"],
  spec: ["behavior", "acceptance"],
  work_package: ["task"],
  verification: ["obligation"],
  implementation: ["change"],
  evidence: ["evidence"],
  review: ["decision", "blocker", "accepted_risk"],
  release_readiness: ["check", "approval", "rollback"],
};
const TRACEABILITY_CLAIM_GAP_TYPES = {
  completion: ["acceptance", "verification"],
  merge: ["implementation", "review"],
  release: ["acceptance", "verification", "review", "approval", "rollback"],
};
const TRACEABILITY_GAP_ITEM_KINDS = {
  acceptance: ["acceptance"],
  verification: ["obligation", "evidence"],
  implementation: ["change"],
  review: ["decision"],
  approval: ["approval"],
  rollback: ["rollback"],
};
const TRACEABILITY_EXEMPTION_FACTS = ["localized_scope", "no_claim", "no_required_gate"];
const TRACEABILITY_ACCEPTED_RISK_STAGES = ["review", "release"];
const TRACEABILITY_CLAIM_FINDING_RULES = {
  completion: { blockers: false, acceptedRiskStages: [] },
  merge: { blockers: true, acceptedRiskStages: ["review"] },
  release: { blockers: true, acceptedRiskStages: TRACEABILITY_ACCEPTED_RISK_STAGES },
};
export const REQUIRED_TRACEABILITY_SCENARIOS = new Map([
  ["complete-implementation-to-review", "valid"],
  ["complete-review-to-release", "valid"],
  ["partial-no-claim", "valid"],
  ["partial-completion-claim-missing-verification", "invalid"],
  ["partial-merge-claim-missing-review", "invalid"],
  ["intentionally-skipped-trivial", "valid"],
  ["trivial-exemption-with-release-claim", "invalid"],
  ["trivial-exemption-with-required-gate", "invalid"],
  ["trivial-exemption-without-observed-facts", "invalid"],
  ["release-exact-gaps", "valid"],
  ["release-gap-acceptance-negative", "invalid"],
  ["release-gap-verification-negative", "invalid"],
  ["release-gap-review-negative", "invalid"],
  ["release-gap-approval-negative", "invalid"],
  ["release-gap-rollback-negative", "invalid"],
  ["stale-reference", "invalid"],
  ["contradictory-claims", "invalid"],
  ["mixed-reference-formats", "invalid"],
  ["revision-omitted-ref", "invalid"],
  ["disconnected-evidence", "invalid"],
  ["required-ref-revision-omitted", "invalid"],
  ["required-ref-string", "invalid"],
  ["subject-ref-revision-omitted", "invalid"],
  ["blocker-ref-revision-omitted", "invalid"],
  ["release-required-ref-omitted", "invalid"],
  ["wrong-kind-blocker-ref", "invalid"],
  ["evidence-item-cross-contamination", "invalid"],
  ["subject-required-disconnected", "invalid"],
  ["merge-unrelated-review-required", "invalid"],
  ["typed-blocker-unrelated-subject", "invalid"],
  ["release-unrelated-review-required", "invalid"],
  ["item-key-collision", "invalid"],
  ["related-blocker-omitted", "invalid"],
  ["one-of-two-blockers-omitted", "invalid"],
  ["accepted-risk-omitted", "invalid"],
  ["claim-subject-label-collision", "valid"],
  ["duplicate-subject-contradiction", "invalid"],
  ["completion-with-later-review-blocker", "valid"],
  ["same-chain-merge-blocker-omitted", "invalid"],
  ["accepted-risk-stage-invalid", "invalid"],
  ["merge-future-accepted-risk", "invalid"],
  ["release-stage-accepted-risk", "valid"],
  ["completion-with-explicit-later-review-blocker", "invalid"],
  ["completion-with-explicit-review-accepted-risk", "invalid"],
]);
const TRACEABILITY_SKILL_PATHS = [
  "skills/requirement-grill/SKILL.md",
  "skills/spec-driven-development/SKILL.md",
  "skills/work-package-compiler/SKILL.md",
  "skills/test-first-verification/SKILL.md",
  "skills/controlled-implementation/SKILL.md",
  "skills/review-final-merge-gate/SKILL.md",
  "skills/release-readiness-gate/SKILL.md",
];
const LIFECYCLE_ARTIFACT_TYPES = ["requirement", "spec", "work_package", "verification", "implementation", "compact"];
const LIFECYCLE_ARTIFACT_SKILL_PATHS = [
  "skills/requirement-grill/SKILL.md",
  "skills/spec-driven-development/SKILL.md",
  "skills/work-package-compiler/SKILL.md",
  "skills/test-first-verification/SKILL.md",
  "skills/controlled-implementation/SKILL.md",
  "skills/skill-router/SKILL.md",
];
const LIFECYCLE_ARTIFACT_ADAPTER_PATHS = [
  "adapters/codex/prompts/skill-implement.md",
  "adapters/codex/prompts/skill-verify.md",
  "adapters/claude-code/project/.claude/commands/skill-implement.md",
  "adapters/claude-code/project/.claude/commands/skill-verify.md",
];
const LIFECYCLE_FIELD_OWNERS = {
  requirement: ["why", "actor", "object", "outcome", "responsibility_boundary", "policy_boundary", "success_condition", "failure_condition", "unresolved_human_decisions", "domain_rule_constraints", "non_goals", "evidence_status"],
  spec: ["behavior_delta", "inputs", "outputs", "state_changes", "error_cases", "edge_cases", "compatibility", "acceptance_criteria", "observable_constraints"],
  work_package: ["allowed_scope", "forbidden_scope", "ordered_tasks", "dependencies", "stop_conditions", "evidence_expectations", "likely_files", "required_gates", "memory_refs"],
  verification: ["behavior_obligations", "regression_obligations", "focused_checks", "broader_checks", "negative_cases", "manual_runtime_checks", "measurement_methods", "required_evidence", "insufficient_evidence_conditions", "completion_evidence", "merge_evidence", "release_evidence", "existing_coverage", "verification_pattern_refs"],
  implementation: ["change_class", "implementation_decisions", "actual_change_boundary", "deviations", "discovered_assumptions", "risks", "blockers", "verification_attempts", "evidence_references", "remaining_limitations", "handoff_state"],
  compact: ["decision", "behavior_delta", "allowed_scope", "forbidden_scope", "proof_obligation", "evidence", "implementation_decisions"],
};
const LIFECYCLE_REQUIRED_FIELDS = {
  requirement: ["why", "actor", "object", "outcome", "responsibility_boundary", "policy_boundary", "success_condition", "failure_condition"],
  spec: ["behavior_delta", "acceptance_criteria"],
  work_package: ["allowed_scope", "forbidden_scope", "ordered_tasks", "dependencies", "stop_conditions", "evidence_expectations"],
  verification: ["behavior_obligations", "focused_checks", "required_evidence", "insufficient_evidence_conditions", "completion_evidence"],
  implementation: ["actual_change_boundary", "verification_attempts", "evidence_references", "handoff_state"],
  compact: ["decision", "behavior_delta", "allowed_scope", "forbidden_scope", "proof_obligation", "evidence"],
};
const EXECUTION_ENVELOPE_PLUGIN_PROJECTION = [
  { canonical: EXECUTION_ENVELOPE_DOC_PATH, packaged: "adapters/claude-code/plugin/contracts/execution-envelope-contract.md" },
  { canonical: LIFECYCLE_TRACEABILITY_CONTRACT_PATH, packaged: "adapters/claude-code/plugin/contracts/lifecycle-traceability-contract.md" },
  { canonical: "schemas/execution-envelope.schema.json", packaged: "adapters/claude-code/plugin/schemas/execution-envelope.schema.json" },
  { canonical: "schemas/codex-risk-action.schema.json", packaged: "adapters/claude-code/plugin/schemas/codex-risk-action.schema.json" },
  { canonical: "schemas/codex-risk-approval-request.schema.json", packaged: "adapters/claude-code/plugin/schemas/codex-risk-approval-request.schema.json" },
  { canonical: "schemas/metrics-event.schema.json", packaged: "adapters/claude-code/plugin/schemas/metrics-event.schema.json" },
  { canonical: "schemas/review-signal-gate-map.json", packaged: "adapters/claude-code/plugin/contracts/review-signal-gate-map.json" },
];
const REVIEW_SIGNAL_GATE_REQUIREMENTS = {
  "review-domain-impact": ["business_rule_change", "workflow_responsibility_change", "permission_change", "notification_change", "reporting_meaning_change", "state_semantics_change", "generated_business_text_change"],
  "review-architecture-impact": ["public_api_change", "public_contract_change", "dependency_direction_change", "persistence_boundary_change", "state_ownership_change", "cross_module_responsibility_change", "infrastructure_change", "deployment_change", "lifecycle_boundary_change", "coupling_change", "boundary_weakness", "hard_to_reverse_boundary"],
  "review-output-quality": ["ui_change", "docs_output_change", "report_output_change", "notification_output_change", "cli_output_change", "api_response_change", "generated_text_change", "generated_output_change", "ai_output_change", "ai_facing_output_change", "structured_output_change", "consumer_facing_wording_change"],
  "review-adversarial-risk": ["untrusted_input", "security_impact", "privacy_impact", "prompt_failure_mode", "generated_output_failure_mode", "critical_workflow_blast_radius", "misuse_path", "release_readiness_risk", "safety_boundary_uncertainty"],
  "review-code-health": ["technical_debt", "code_smell", "duplication", "dead_code", "maintainability_risk", "testability_risk", "performance_risk", "dependency_tooling_risk", "boundary_weakness", "repeated_finding"],
  "review-automated-gate": ["automated_evidence_required"],
  "risk-gate": ["destructive_action", "external_effect", "auth_change", "secret_change", "production_change", "dependency_change", "migration_change", "billing_change", "email_change", "infrastructure_change", "deployment_change"],
  "adr-review": ["architecture_decision", "hard_to_reverse_boundary"],
  "release-readiness-gate": ["release_readiness", "release_candidate"],
};
const REVIEW_HEAVY_GATES = [
  "review-domain-impact",
  "review-architecture-impact",
  "review-output-quality",
  "review-adversarial-risk",
  "review-code-health",
  "risk-gate",
  "adr-review",
  "release-readiness-gate",
];
const EXECUTION_ENVELOPE_SESSION_STATE_PATH = "docs/agent-session-state-contract.md";
const EXECUTION_ENVELOPE_SKILL_PATHS = [
  "skills/operating-mode-router/SKILL.md",
  "skills/skill-router/SKILL.md",
  "skills/requirement-grill/SKILL.md",
  "skills/spec-driven-development/SKILL.md",
  "skills/work-package-compiler/SKILL.md",
  "skills/controlled-implementation/SKILL.md",
  "skills/test-first-verification/SKILL.md",
  "skills/doubt-driven-development/SKILL.md",
  "skills/review-router/SKILL.md",
  "skills/review-domain-impact/SKILL.md",
  "skills/review-final-merge-gate/SKILL.md",
  "skills/handoff-generation/SKILL.md",
];
const ROUTING_DECISION_SKILL_PATHS = [
  "skills/operating-mode-router/SKILL.md",
  "skills/skill-router/SKILL.md",
];
const EXECUTION_ENVELOPE_ADAPTER_PATHS = [
  "adapters/codex/prompts/skill-implement.md",
  "adapters/codex/prompts/skill-investigate.md",
  "adapters/codex/prompts/skill-review.md",
  "adapters/codex/prompts/skill-verify.md",
  "adapters/codex/prompts/skill-handoff.md",
  "adapters/claude-code/project/.claude/commands/skill-implement.md",
  "adapters/claude-code/project/.claude/commands/skill-investigate.md",
  "adapters/claude-code/project/.claude/commands/skill-review.md",
  "adapters/claude-code/project/.claude/commands/skill-verify.md",
  "adapters/claude-code/project/.claude/commands/skill-handoff.md",
  "adapters/claude-code/github-actions/claude-review-on-mention.yml",
  "adapters/claude-code/plugin/skills/implement/SKILL.md",
  "adapters/claude-code/plugin/skills/investigate/SKILL.md",
  "adapters/claude-code/plugin/skills/review-pr/SKILL.md",
  "adapters/claude-code/plugin/skills/verify/SKILL.md",
  "adapters/claude-code/plugin/skills/handoff/SKILL.md",
];
const DUPLICATED_EXECUTION_ENVELOPE_FIELDS = ["Selected work mode:", "User-facing route:", "Internal route:", "Route confidence:", "Evidence checked:"];
const REQUIRED_CLAUDE_ADAPTER_PATHS = [
  "adapters/claude-code/README.md",
  "adapters/claude-code/project/.claude/skills/README.md",
  "adapters/claude-code/project/.claude/commands/skill-review.md",
  "adapters/claude-code/project/.claude/commands/skill-implement.md",
  "adapters/claude-code/project/.claude/commands/skill-investigate.md",
  "adapters/claude-code/project/.claude/commands/skill-verify.md",
  "adapters/claude-code/project/.claude/commands/skill-handoff.md",
  "adapters/claude-code/project/.claude/commands/skill-report.md",
  "adapters/claude-code/project/.claude/commands/skill-ledger-refresh.md",
  "adapters/claude-code/project/.claude/hooks/hooks.json",
  "adapters/claude-code/github-actions/claude-review-on-mention.yml",
  "adapters/claude-code/github-actions/README.md",
  "adapters/claude-code/plugin/.claude-plugin/plugin.json",
  "adapters/claude-code/plugin/README.md",
  "adapters/claude-code/plugin/contracts/claim-evidence-status-contract.md",
  "adapters/claude-code/plugin/contracts/execution-envelope-contract.md",
  "adapters/claude-code/plugin/schemas/claim-evidence-status.schema.json",
  "adapters/claude-code/plugin/schemas/codex-risk-action.schema.json",
  "adapters/claude-code/plugin/schemas/codex-risk-approval-request.schema.json",
  "adapters/claude-code/plugin/schemas/execution-envelope.schema.json",
  "adapters/claude-code/plugin/schemas/metrics-event.schema.json",
  "adapters/claude-code/plugin/scripts/claim-evidence-status.mjs",
  "adapters/claude-code/plugin/skills/evidence-ledger/SKILL.md",
  "adapters/claude-code/plugin/skills/implement/SKILL.md",
  "adapters/claude-code/plugin/skills/investigate/SKILL.md",
  "adapters/claude-code/plugin/skills/review-pr/SKILL.md",
  "adapters/claude-code/plugin/skills/verify/SKILL.md",
  "adapters/claude-code/plugin/skills/handoff/SKILL.md",
  "adapters/claude-code/plugin/skills/adoption-report/SKILL.md",
  "adapters/claude-code/plugin/skills/ledger-refresh/SKILL.md",
  "adapters/claude-code/plugin/skills/implementation-context-check/SKILL.md",
  "adapters/claude-code/plugin/templates/implement.md",
  "adapters/claude-code/plugin/templates/investigate.md",
  "adapters/claude-code/plugin/templates/review-pr.md",
  "adapters/claude-code/plugin/templates/verify.md",
  "adapters/claude-code/plugin/templates/handoff.md",
  "adapters/claude-code/plugin/hooks/hooks.json",
  "adapters/claude-code/plugin/bin/ai-skills-metrics-record",
];
const REQUIRED_CODEX_ADAPTER_PATHS = [
  "adapters/codex/README.md",
  "adapters/codex/commands/codex-exec.md",
  "adapters/codex/project/.agents/skills/README.md",
  "adapters/codex/prompts/skill-implement.md",
  "adapters/codex/prompts/skill-investigate.md",
  "adapters/codex/prompts/skill-review.md",
  "adapters/codex/prompts/skill-verify.md",
  "adapters/codex/prompts/skill-handoff.md",
];
const REQUIRED_ADAPTER_RUNTIME_PATHS = [
  "scripts/adapter-runtime-event.mjs",
  "scripts/adapter-runtime-bundle.mjs",
  "scripts/adapter-cross-conformance.mjs",
  "scripts/adapter-runtime-smoke.mjs",
  "scripts/test-adapter-cross-conformance.mjs",
  "scripts/test-adapter-runtime-migration.mjs",
  "scripts/test-adapter-runtime-event.mjs",
  "scripts/codex-runtime-profile.mjs",
  "scripts/fixed-entry-profile.mjs",
  "scripts/claude-fixed-entry-profile.mjs",
  "scripts/claude-plugin-fixed-entries.mjs",
  "scripts/test-fixed-entry-profiles.mjs",
  "scripts/codex-exec-runner.mjs",
  "scripts/execution-envelope.mjs",
];
const REQUIRED_OBSERVABILITY_DOCS = [
  "docs/adapter-deployment-governance.md",
  "docs/observability-runtime-contract.md",
  "docs/operation-automation-contract.md",
  "docs/debt-lifecycle-contract.md",
  "docs/metrics-event-contract.md",
  "docs/ai/skill-adoption-metrics.md",
  "docs/ai/adoption-report-template.md",
  "docs/ai/observability-config.yml",
];
const OBSERVABILITY_CONFIG_PATH = "docs/ai/observability-config.yml";
const ADAPTER_DEPLOYMENT_GOVERNANCE_PATH = "docs/adapter-deployment-governance.md";
const PATTERN_B_WORKFLOW_PATH = "adapters/claude-code/github-actions/claude-review-on-mention.yml";
const CORE_KERNEL_INSTALLER_PATH = "scripts/install-kernel.mjs";
const CODEX_ADAPTER_INSTALLER_PATH = "scripts/install-codex-adapter.mjs";
const CLAUDE_ADAPTER_INSTALLER_PATH = "scripts/install-claude-adapter.mjs";
const REQUIRED_DEFAULT_REVIEW_SKILLS = [
  "operating-mode-router",
  "skill-router",
  "next-best-change-finder",
  "requirement-grill",
  "work-package-compiler",
  "domain-rule-ledger",
  "engineering-pattern-ledger",
  "verification-pattern-ledger",
  "spec-driven-development",
  "controlled-implementation",
  "test-first-verification",
  "doubt-driven-development",
  "handoff-generation",
  "review-router",
  "review-automated-gate",
  "review-ai-quality",
  "review-code-health",
  "review-domain-impact",
  "review-to-rule-compiler",
  "review-finding-compiler",
  "review-architecture-impact",
  "architecture-decision-memory",
  "review-output-quality",
  "review-adversarial-risk",
  "review-final-merge-gate",
  "documentation-knowledge-compiler",
  "evidence-ledger",
  "risk-gate",
  "adr-review",
  "improvement-ledger",
  "skill-adoption-metrics",
  "engineering-capability-evaluation",
];
const REQUIRED_COMMAND_TEMPLATES = [
  "skill-review.md",
  "skill-implement.md",
  "skill-investigate.md",
  "skill-verify.md",
  "skill-handoff.md",
  "skill-report.md",
  "skill-ledger-refresh.md",
];
const FORBIDDEN_OPERATION_AUTOMATION_SKILL = "skills/operation-automation/SKILL.md";
const FORBIDDEN_OPERATION_AUTOMATION_SKILL_UNDERSCORE = "skills/operation_automation/SKILL.md";
const ALLOWED_ROUTE_PHRASE_CONTEXTS = [
  "spec-driven-development -> work-package-compiler when packaging is needed -> test-first-verification for reusable Verification Contract -> controlled-implementation -> test-first-verification for evidence",
  "doubt-driven-development -> test-first-verification for reproduction and Verification Contract -> controlled-implementation -> test-first-verification for regression proof",
];
const REQUIRED_SKILL_GROUPS = [
  "mode_routing",
  "delivery_quality",
  "adoption_bootstrap",
  "observability_metrics",
  "operation_automation",
];
const REQUIRED_SKILL_GROUP_SET = new Set(REQUIRED_SKILL_GROUPS);
const SKILL_PLANES = ["execution", "knowledge", "control"];
const SKILL_PLANE_SET = new Set(SKILL_PLANES);
const REQUIRED_PROJECTION_PACKS = ["daily_delivery", "organizational_intelligence"];
const CONTEXT_METADATA_FILES = [
  "docs/ai/review-context.md",
  "docs/ai/implementation-context.md",
];
const REQUIRED_CONTEXT_METADATA_FIELDS = ["context_status", "last_updated", "evidence_owner", "source_scope"];
const ALLOWED_CONTEXT_STATUSES = new Set(["template", "initialized", "stale"]);
const IMPROVEMENT_LEDGER_PATH = "docs/ai/improvement-ledger.md";
const REQUIRED_LEDGER_METADATA_FIELDS = ["ledger_status", "last_updated", "evidence_owner", "source_scope"];
const ALLOWED_LEDGER_STATUSES = new Set(["template", "active", "archived"]);
const LEDGER_ENTRY_SECTIONS = new Set([
  "Open Improvement Items",
  "Converted-to-Rule Items",
  "Converted-to-Check Items",
  "Resolved Items",
  "Accepted / Wont-Fix Items",
]);
const REQUIRED_LEDGER_FIELDS = [
  "ID",
  "Source",
  "Finding",
  "Category",
  "Evidence",
  "Impact",
  "Severity",
  "Urgency",
  "Decision",
  "Recommended action",
  "Prevention target",
  "Owner",
  "Status",
  "Created date",
  "Refresh date",
  "Close condition",
];
const LEDGER_TABLE_FIELDS = [
  ...REQUIRED_LEDGER_FIELDS,
  "Repeat pattern",
  "Proposed rule or check",
  "Scope",
];
const ALLOWED_LEDGER_ROW_STATUSES = new Set([
  "open",
  "triaged",
  "accepted",
  "planned",
  "in_progress",
  "resolved",
  "converted_to_rule",
  "converted_to_check",
  "wont_fix",
  "stale",
]);
const ALLOWED_LEDGER_DECISIONS = new Set([
  "fix_now",
  "separate_pr",
  "backlog",
  "convert_to_rule",
  "convert_to_check",
  "accept",
  "wont_fix",
  "needs_more_evidence",
]);
const LEDGER_REFRESH_EXEMPT_STATUSES = new Set(["stale", "resolved", "wont_fix"]);
const EXECUTABLE_CHECK_TARGET_PATTERN = /\b(validation script|lint|test|check|ci)\b/i;
const WEAK_EVIDENCE_PATTERN = /\b(Hypothesis|Unknown)\b/i;
const DOMAIN_RULE_LEDGER_PATH = "docs/ai/domain-rule-ledger.md";
const REQUIRED_DOMAIN_RULE_METADATA_FIELDS = ["ledger_status", "last_updated", "evidence_owner", "source_scope"];
const ALLOWED_DOMAIN_RULE_LEDGER_STATUSES = new Set(["template", "active", "archived"]);
const DOMAIN_RULE_ENTRY_SECTIONS = new Set(["Domain Rule Entries"]);
const REQUIRED_DOMAIN_RULE_FIELDS = [
  "ID",
  "Rule",
  "Business object",
  "Business actor",
  "Workflow",
  "State / condition",
  "Source",
  "Evidence status",
  "Authority status",
  "Record state",
  "Applies to",
  "Used by",
  "Last checked",
  "Staleness trigger",
  "Owner",
];
const ALLOWED_DOMAIN_RULE_EVIDENCE_STATUSES = new Set([
  "Verified",
  "Supported",
  "Hypothesis",
  "Unknown",
  "Falsified",
]);
const ALLOWED_DOMAIN_RULE_AUTHORITY_STATUSES = new Set(["not_asserted", "human_confirmed"]);
const ALLOWED_DOMAIN_RULE_RECORD_STATES = new Set(["active", "deprecated", "contradicted"]);
const CLAIM_EVIDENCE_SCHEMA_PATH = "schemas/claim-evidence-status.schema.json";
const CLAIM_EVIDENCE_CONTRACT_DOC_PATH = "docs/claim-evidence-status-contract.md";
const CLAIM_EVIDENCE_ADR_PATH = "docs/adr/0006-claim-evidence-status-boundary.md";
const CLAIM_EVIDENCE_PLUGIN_PROJECTION = Object.freeze([
  { canonical: CLAIM_EVIDENCE_CONTRACT_DOC_PATH, packaged: "adapters/claude-code/plugin/contracts/claim-evidence-status-contract.md" },
  { canonical: CLAIM_EVIDENCE_SCHEMA_PATH, packaged: "adapters/claude-code/plugin/schemas/claim-evidence-status.schema.json" },
  { canonical: "skills/evidence-ledger/SKILL.md", packaged: "adapters/claude-code/plugin/skills/evidence-ledger/SKILL.md" },
  { canonical: "scripts/claim-evidence-status.mjs", packaged: "adapters/claude-code/plugin/scripts/claim-evidence-status.mjs" },
]);
const CANONICAL_CLAIM_EVIDENCE_STATUSES = Object.freeze(["Verified", "Supported", "Hypothesis", "Unknown", "Falsified"]);
const FORMAL_CLAIM_EVIDENCE_TRIGGER_IDS = Object.freeze([
  "explicit_claim_audit",
  "multiple_material_claims",
  "high_stakes_readiness",
  "cross_artifact_synthesis",
  "stable_claim_ids",
]);
const DIRECT_CLAIM_EVIDENCE_SCHEMA_CONSUMERS = Object.freeze([
  "schemas/domain-rule-ledger-entry.schema.json",
  "schemas/review-rule-ledger-entry.schema.json",
  "schemas/engineering-pattern-ledger-entry.schema.json",
  "schemas/verification-pattern-ledger-entry.schema.json",
  "schemas/architecture-decision-memory-entry.schema.json",
  "schemas/documentation-knowledge-ledger-entry.schema.json",
  "schemas/engineering-capability-ledger-entry.schema.json",
]);
const CLAIM_EVIDENCE_SEPARATION_REQUIREMENTS = Object.freeze({
  "schemas/domain-rule-ledger-entry.schema.json": ["authority_status", "record_state"],
  "schemas/review-rule-ledger-entry.schema.json": ["authority_status", "record_state"],
  "schemas/engineering-pattern-ledger-entry.schema.json": ["authority_status", "record_state"],
  "schemas/verification-pattern-ledger-entry.schema.json": ["authority_status", "record_state"],
  "schemas/architecture-decision-memory-entry.schema.json": ["authority_status", "record_state"],
  "schemas/documentation-knowledge-ledger-entry.schema.json": ["authority_status", "freshness_status"],
  "schemas/engineering-capability-ledger-entry.schema.json": ["authority_status", "assessment_state"],
});
const VERIFICATION_PROOF_POLICY_SCHEMA_PATH = "schemas/verification-proof-policy.schema.json";
const VERIFICATION_PROOF_POLICY_CONTRACT_PATH = "docs/verification-proof-policy-contract.md";
const VERIFICATION_PROOF_POLICY_ADR_PATH = "docs/adr/0008-monotonic-verification-proof-path.md";
const VERIFICATION_PROOF_POLICY_FIXTURE_PATH = "docs/fixtures/verification-proof-policy-cases.json";
const VERIFICATION_PROOF_FORMAL_BASELINE_PATH = "docs/fixtures/verification-proof-formal-baseline.md";
const VERIFICATION_PROOF_POLICY_MODULE_PATH = "scripts/verification-proof-policy.mjs";
const VERIFICATION_PROOF_POLICY_TEST_PATH = "scripts/test-verification-proof-policy.mjs";
const VERIFICATION_PROOF_POLICY_MANIFEST_PATHS = Object.freeze({
  docs: Object.freeze([
    VERIFICATION_PROOF_POLICY_CONTRACT_PATH,
    VERIFICATION_PROOF_POLICY_ADR_PATH,
    VERIFICATION_PROOF_FORMAL_BASELINE_PATH,
    VERIFICATION_PROOF_POLICY_FIXTURE_PATH,
  ]),
  schemas: Object.freeze([VERIFICATION_PROOF_POLICY_SCHEMA_PATH]),
  adapters: Object.freeze([VERIFICATION_PROOF_POLICY_MODULE_PATH, VERIFICATION_PROOF_POLICY_TEST_PATH]),
});
const VERIFICATION_PROOF_POLICY_CORE_ASSETS = Object.freeze([
  VERIFICATION_PROOF_POLICY_CONTRACT_PATH,
  VERIFICATION_PROOF_POLICY_SCHEMA_PATH,
]);
const VERIFICATION_PROOF_POLICY_RAW_PATH_PROJECTIONS = Object.freeze([
  "skills/test-first-verification/SKILL.md",
  "skills/controlled-implementation/SKILL.md",
  "skills/refactor-implementation/SKILL.md",
  "adapters/claude-code/project/.claude/commands/skill-implement.md",
  "adapters/claude-code/project/.claude/commands/skill-investigate.md",
  "adapters/claude-code/project/.claude/commands/skill-verify.md",
]);
function parseArgs(argv) {
  const args = {
    root: DEFAULT_ROOT,
    writeReport: false,
    skipReportCheck: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--root") {
      args.root = resolve(argv[++i]);
    } else if (arg === "--write-report") {
      args.writeReport = true;
    } else if (arg === "--skip-report-check") {
      args.skipReportCheck = true;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return args;
}

function printHelp() {
  console.log(`Usage: node scripts/validate-repo.mjs [options]

Options:
  --root <path>            Repository root to validate. Defaults to this repository.
  --write-report           Regenerate docs/validation-report.md.
  --skip-report-check      Skip docs/validation-report.md freshness check. Intended for fixtures.
  -h, --help               Show this help.
`);
}

function fail(errors, section, message) {
  errors.push({ section, message });
}

export function validateAdapterCapabilityClaims(root, errors) {
  for (const finding of findUnsupportedCapabilityClaims(root, root)) {
    fail(errors, "adapter capability claims", `${finding.file}: ${finding.adapter} claim exceeds ${finding.status} evidence for ${finding.capability}`);
  }
}

export function validateAskAutomationActionPinsText(text) {
  const errors = [];
  const usesPattern = /^\s*(?:-\s+)?uses:\s+([^@\s]+)@([^\s#]+)(?:\s+#\s*(\S.*))?\s*$/gmu;
  const lines = text.split(/\r?\n/u);
  let externalUses = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!/^\s*(?:-\s+)?uses:/u.test(line)) continue;
    usesPattern.lastIndex = 0;
    const match = usesPattern.exec(line);
    if (!match) {
      errors.push(`line ${index + 1}: malformed Action reference`);
      continue;
    }
    const [, action, revision, comment] = match;
    if (action.startsWith("./")) continue;
    externalUses += 1;
    const approved = APPROVED_ASK_AUTOMATION_ACTION_PINS[action];
    if (!approved) {
      errors.push(`line ${index + 1}: Action ${action} is not in the automation allowlist`);
      continue;
    }
    if (!/^[a-f0-9]{40}$/u.test(revision)) errors.push(`line ${index + 1}: Action ${action} must use a full 40-character commit SHA`);
    else if (revision !== approved.sha) errors.push(`line ${index + 1}: Action ${action} commit SHA is not the reviewed pin`);
    if (!comment) errors.push(`line ${index + 1}: Action ${action} requires a version comment`);
    else if (comment.trim() !== approved.version) errors.push(`line ${index + 1}: Action ${action} version comment must be ${approved.version}`);
  }
  if (externalUses === 0) errors.push("automation workflow must contain pinned external Actions");
  return errors;
}

function validateAskAutomationActionPins(root, errors) {
  const path = resolve(root, ASK_AUTOMATION_WORKFLOW_PATH);
  if (!existsSync(path)) return;
  for (const message of validateAskAutomationActionPinsText(readFileSync(path, "utf8"))) fail(errors, "ASK automation Action pins", message);
}

function validateSkillEffectivenessOutcomeContract(root, manifest, errors) {
  if (!manifest?.skills?.includes("skill-effectiveness-evaluation")) return;
  const section = "one-task Skill effectiveness outcome";
  const requiredDocs = [
    "docs/skill-effectiveness-evaluation-contract.md",
    "docs/adr/0010-one-task-effectiveness-authority-boundary.md",
    "docs/fixtures/skill-effectiveness-outcome-cases.json",
  ];
  const requiredSchemas = [
    "schemas/effectiveness-decision-vocabulary.schema.json",
    "schemas/skill-effectiveness-outcome.schema.json",
  ];
  const immutableAssets = [
    "docs/skill-effectiveness-evaluation-contract.md",
    "schemas/effectiveness-decision-vocabulary.schema.json",
    "schemas/skill-effectiveness-outcome.schema.json",
  ];
  for (const path of requiredDocs) {
    if (!manifest?.docs?.includes(path)) fail(errors, section, `manifest docs inventory is missing ${path}`);
  }
  for (const path of requiredSchemas) {
    if (!manifest?.schemas?.includes(path)) fail(errors, section, `manifest schema inventory is missing ${path}`);
  }
  for (const path of immutableAssets) {
    if (!CORE_IMMUTABLE_CONTRACT_ASSETS.includes(path)) fail(errors, section, `core installer immutable inventory is missing ${path}`);
  }
  for (const path of ["scripts/json-schema-validation.mjs", "scripts/skill-effectiveness-outcome.mjs"]) {
    if (!CORE_IMMUTABLE_RUNTIME_ASSETS.includes(path)) fail(errors, section, `core installer immutable runtime inventory is missing ${path}`);
    if (!CORE_OWNED_IMMUTABLE_ASSETS.includes(path)) fail(errors, section, `combined core immutable inventory is missing ${path}`);
    if (!existsSync(resolve(root, path))) fail(errors, section, `required semantic runtime is missing ${path}`);
  }

  const skillPath = resolve(root, "skills/skill-effectiveness-evaluation/SKILL.md");
  const canonicalSkillText = existsSync(skillPath) ? readFileSync(skillPath, "utf8") : "";
  for (const token of [
    "scripts/skill-effectiveness-outcome.mjs",
    "build <input.json|->",
    "validate <outcome.json|->",
  ]) {
    if (!canonicalSkillText.includes(token)) fail(errors, section, `canonical Skill must require semantic CLI token: ${token}`);
  }
  const semanticText = existsSync(resolve(root, "scripts/skill-effectiveness-outcome.mjs"))
    ? readFileSync(resolve(root, "scripts/skill-effectiveness-outcome.mjs"), "utf8")
    : "";
  if (!semanticText.includes('from "./json-schema-validation.mjs"') || !semanticText.includes('["build", "validate"]')) {
    fail(errors, section, "semantic builder/validator must consume the shared Schema runtime and expose build/validate CLI commands");
  }
  const envelopeText = existsSync(resolve(root, "scripts/execution-envelope.mjs"))
    ? readFileSync(resolve(root, "scripts/execution-envelope.mjs"), "utf8")
    : "";
  if (!envelopeText.includes('from "./json-schema-validation.mjs"') || !envelopeText.includes('export { validateJsonSchema } from "./json-schema-validation.mjs"')) {
    fail(errors, section, "Execution Envelope must consume and re-export the shared JSON Schema validator");
  }
  const promptRecipeText = existsSync(resolve(root, "docs/prompt-recipes-ja.md"))
    ? readFileSync(resolve(root, "docs/prompt-recipes-ja.md"), "utf8")
    : "";
  const promptSection = promptRecipeText.split("## Skill effectiveness evaluation", 2)[1]?.split("\n## ", 1)[0] ?? "";
  if (promptSection.includes("- Confidence") || !promptSection.includes("- Evidence limitations")) {
    fail(errors, section, "Skill effectiveness prompt recipe must use Evidence limitations instead of Confidence");
  }

  const fixturePath = resolve(root, "docs/fixtures/skill-effectiveness-outcome-cases.json");
  if (!existsSync(fixturePath)) {
    fail(errors, section, "fixture catalog is missing");
  } else {
    try {
      const catalog = readJsonFileStrict(fixturePath, "one-task Skill effectiveness outcome fixture catalog");
      for (const contractIssue of validateSkillEffectivenessFixtureCatalog(catalog)) fail(errors, section, contractIssue);
    } catch (error) {
      fail(errors, section, `fixture catalog is invalid: ${error.message}`);
    }
  }

  for (const path of ["schemas/evolution-experiment.schema.json", "schemas/evolution-recommendation.schema.json"]) {
    const absolutePath = resolve(root, path);
    const text = existsSync(absolutePath) ? readFileSync(absolutePath, "utf8") : "";
    if (!text.includes('"$ref": "effectiveness-decision-vocabulary.schema.json#/$defs/overallRecommendation"')) {
      fail(errors, section, `${path} must reference the shared overall recommendation vocabulary`);
    }
  }

  const skillText = readFileSync(resolve(root, "skills/skill-effectiveness-evaluation/SKILL.md"), "utf8");
  const recipeText = readFileSync(resolve(root, "docs/prompt-recipes-ja.md"), "utf8");
  for (const [path, text] of [["skills/skill-effectiveness-evaluation/SKILL.md", skillText], ["docs/prompt-recipes-ja.md", recipeText]]) {
    if (/\b0\s*-\s*100\b/u.test(text)) fail(errors, section, `${path} must not request an unanchored 0-100 effectiveness score`);
  }
  for (const token of [
    "docs/skill-effectiveness-evaluation-contract.md",
    "schemas/skill-effectiveness-outcome.schema.json",
    "schemas/effectiveness-decision-vocabulary.schema.json",
  ]) {
    if (!skillText.includes(token)) fail(errors, section, `Skill contract must name ${token}`);
  }

  try {
    const plan = readJsonFileStrict(resolve(root, ".github/ask-automation/validation-plan.json"), "immutable validation plan");
    const command = plan.commands?.find(({ id }) => id === "skill_effectiveness_outcome_contract");
    if (JSON.stringify(command?.argv) !== JSON.stringify(["node", "scripts/test-skill-effectiveness-outcome.mjs"])) {
      fail(errors, section, "immutable validation plan must run the focused outcome contract test");
    }
  } catch (error) {
    fail(errors, section, `immutable validation plan is unavailable: ${error.message}`);
  }
  const workflowText = readFileSync(resolve(root, ".github/workflows/validate.yml"), "utf8");
  if (!workflowText.includes("run: node scripts/test-skill-effectiveness-outcome.mjs")) {
    fail(errors, section, "repository validation workflow must run the focused outcome contract test");
  }
}

function validateAdaptivePortfolioCatalog(root, errors) {
  try {
    return {
      valid: true,
      ...validatePortfolioCatalogArtifacts({ root }),
    };
  } catch (error) {
    fail(errors, "portfolio catalog", error.message);
    return {
      valid: false,
      primaryFixtureCount: 0,
      calibrationFixtureCount: 0,
      domainCount: 0,
      backendApiSecurityCount: 0,
      pairCount: 0,
      maximumSimilarityScore: "unknown",
      catalogDigest: "unknown",
      reportDigest: "unknown",
    };
  }
}

function validateAdaptivePortfolioPolicy(root, errors) {
  try {
    return {
      valid: true,
      ...validatePortfolioPolicyArtifacts({ root }),
    };
  } catch (error) {
    fail(errors, "portfolio policy", error.message);
    return {
      valid: false,
      policyRevision: "unknown",
      policyStatus: "unknown",
      catalogDigest: "unknown",
      manifestDigest: "unknown",
      admissionGateCount: 0,
      lifecycleStateCount: 0,
      requirementKindCount: 0,
      frequencyBandCount: 0,
      impactBandCount: 0,
      ceilingThreshold: "unknown",
      floorThreshold: "unknown",
    };
  }
}

function validateAdaptivePortfolioDesignAdmission(root, errors) {
  try {
    return {
      valid: true,
      ...validatePortfolioDesignAdmissionArtifacts({ root }),
    };
  } catch (error) {
    fail(errors, "portfolio design admission", error.message);
    return {
      valid: false,
      revision: "unknown",
      designLifecycleState: "unknown",
      policyRevision: "unknown",
      manifestDigest: "unknown",
      reviewPackageDigest: "unknown",
      recordCount: 0,
      pendingIndependentReviewCount: 0,
      approvedReviewCount: 0,
    };
  }
}

function validateAdaptivePortfolioDesignReview(root, errors) {
  try {
    const review = validatePortfolioDesignIndependentReview({ root });
    const state = validatePortfolioDesignReviewedState({ root });
    return { valid: true, ...review, ...state };
  } catch (error) {
    fail(errors, "portfolio design review", error.message);
    return {
      valid: false,
      reviewRevision: "unknown",
      reviewedHeadSha: "unknown",
      reviewerIdentity: "unknown",
      reviewerClass: "unknown",
      humanReview: "unknown",
      reviewedFixtureCount: 0,
      passedPortfolioDimensionCount: 0,
      reviewRecordDigest: "unknown",
      projectedState: "unknown",
      finalAdmissionImplied: "unknown",
      implementationAuthorized: "unknown",
      projectionDigest: "unknown",
    };
  }
}

function readJson(root, path, errors) {
  const absolutePath = resolve(root, path);
  try {
    return JSON.parse(readFileSync(absolutePath, "utf8"));
  } catch (error) {
    fail(errors, "manifest", `${path} is not valid JSON: ${error.message}`);
    return null;
  }
}

function listSkillDirectories(root) {
  const skillsPath = resolve(root, "skills");
  if (!existsSync(skillsPath)) {
    return [];
  }

  return readdirSync(skillsPath)
    .filter((entry) => {
      const entryPath = resolve(skillsPath, entry);
      return statSync(entryPath).isDirectory();
    })
    .sort();
}

function parseFrontmatter(text) {
  const frontmatter = new Map();
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) {
    return frontmatter;
  }

  for (const line of match[1].split("\n")) {
    const keyValue = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (keyValue) {
      frontmatter.set(keyValue[1], keyValue[2].replace(/^["']|["']$/g, ""));
    }
  }

  return frontmatter;
}

function countWords(text) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length;
}

function validateManifest(root, manifest, skillDirectories, errors) {
  if (!manifest) {
    return;
  }

  for (const key of ["skills", "docs", "examples"]) {
    if (!Array.isArray(manifest[key])) {
      fail(errors, "manifest", `manifest.json.${key} must be an array`);
      continue;
    }

    const duplicates = manifest[key].filter((value, index) => manifest[key].indexOf(value) !== index);
    if (duplicates.length > 0) {
      fail(errors, "manifest", `manifest.json.${key} contains duplicate entries: ${[...new Set(duplicates)].join(", ")}`);
    }
  }

  if (!Array.isArray(manifest.skills)) {
    return;
  }

  const manifestSkills = [...manifest.skills].sort();
  const missingDirectories = manifestSkills.filter((skill) => !skillDirectories.includes(skill));
  const extraDirectories = skillDirectories.filter((skill) => !manifestSkills.includes(skill));

  for (const skill of missingDirectories) {
    fail(errors, "manifest", `manifest.json lists '${skill}', but skills/${skill}/SKILL.md is missing`);
  }
  for (const skill of extraDirectories) {
    fail(errors, "manifest", `skills/${skill}/SKILL.md exists, but '${skill}' is missing from manifest.json.skills`);
  }
}

function validateSkillGroups(manifest, errors) {
  const checks = [];
  if (!manifest) {
    return checks;
  }

  const manifestSkills = Array.isArray(manifest.skills) ? manifest.skills : [];
  const manifestSkillSet = new Set(manifestSkills);
  const skillGroups = manifest.skill_groups;
  const allowedMultiGroupSkills = Array.isArray(manifest.allowed_multi_group_skills)
    ? manifest.allowed_multi_group_skills
    : [];
  const allowedMultiGroupSet = new Set(allowedMultiGroupSkills);

  if (!skillGroups || Array.isArray(skillGroups) || typeof skillGroups !== "object") {
    fail(errors, "skill groups", "manifest.json.skill_groups must exist and be an object");
    return checks;
  }

  if (
    manifest.allowed_multi_group_skills !== undefined
    && !Array.isArray(manifest.allowed_multi_group_skills)
  ) {
    fail(errors, "skill groups", "manifest.json.allowed_multi_group_skills must be an array when present");
  }

  const allowedDuplicates = allowedMultiGroupSkills.filter((skill, index) => allowedMultiGroupSkills.indexOf(skill) !== index);
  if (allowedDuplicates.length > 0) {
    fail(errors, "skill groups", `manifest.json.allowed_multi_group_skills contains duplicate entries: ${[...new Set(allowedDuplicates)].join(", ")}`);
  }
  for (const skill of allowedMultiGroupSkills) {
    if (!manifestSkillSet.has(skill)) {
      fail(errors, "skill groups", `manifest.json.allowed_multi_group_skills lists '${skill}', but manifest.json.skills does not list it`);
    }
  }

  const groupNames = Object.keys(skillGroups).sort();
  for (const group of groupNames) {
    if (!REQUIRED_SKILL_GROUP_SET.has(group)) {
      fail(errors, "skill groups", `manifest.json.skill_groups contains invalid group '${group}'`);
    }
  }
  for (const group of REQUIRED_SKILL_GROUPS) {
    if (!Object.hasOwn(skillGroups, group)) {
      fail(errors, "skill groups", `manifest.json.skill_groups is missing required group '${group}'`);
    }
  }

  const memberships = new Map();
  for (const group of REQUIRED_SKILL_GROUPS) {
    const skills = skillGroups[group];
    if (!Array.isArray(skills)) {
      fail(errors, "skill groups", `manifest.json.skill_groups.${group} must be an array`);
      checks.push({ group, count: 0, skills: [] });
      continue;
    }

    const duplicates = skills.filter((skill, index) => skills.indexOf(skill) !== index);
    if (duplicates.length > 0) {
      fail(errors, "skill groups", `manifest.json.skill_groups.${group} contains duplicate entries: ${[...new Set(duplicates)].join(", ")}`);
    }

    for (const skill of skills) {
      if (typeof skill !== "string") {
        fail(errors, "skill groups", `manifest.json.skill_groups.${group} contains a non-string skill entry`);
        continue;
      }
      if (!manifestSkillSet.has(skill)) {
        fail(errors, "skill groups", `manifest.json.skill_groups.${group} contains '${skill}', but manifest.json.skills does not list it`);
      }
      if (!memberships.has(skill)) {
        memberships.set(skill, new Set());
      }
      memberships.get(skill).add(group);
    }

    checks.push({ group, count: skills.length, skills: [...skills] });
  }

  for (const skill of manifestSkills) {
    const groups = memberships.get(skill) ?? new Set();
    if (groups.size === 0) {
      fail(errors, "skill groups", `manifest.json.skills entry '${skill}' is not assigned to a skill group`);
    } else if (groups.size > 1 && !allowedMultiGroupSet.has(skill)) {
      fail(errors, "skill groups", `manifest.json.skills entry '${skill}' appears in multiple skill_groups (${[...groups].join(", ")}) but is not listed in allowed_multi_group_skills`);
    }
  }

  return checks;
}

function validatePlaneModel(root, manifest, errors) {
  const checks = { assignments: {}, projectionPacks: [], crossPlaneTransitions: [], capabilityGate: false };
  if (!manifest) return checks;

  const manifestSkills = Array.isArray(manifest.skills) ? manifest.skills : [];
  const manifestSkillSet = new Set(manifestSkills);
  const assignments = manifest.skill_planes;
  if (!assignments || Array.isArray(assignments) || typeof assignments !== "object") {
    fail(errors, "skill planes", "manifest.json.skill_planes must exist and be an object");
  } else {
    for (const [skill, plane] of Object.entries(assignments)) {
      if (!manifestSkillSet.has(skill)) {
        fail(errors, "skill planes", `manifest.json.skill_planes contains unknown skill '${skill}'`);
      }
      if (!SKILL_PLANE_SET.has(plane)) {
        fail(errors, "skill planes", `manifest.json.skill_planes.${skill} has invalid plane '${plane}'`);
      } else {
        checks.assignments[plane] = (checks.assignments[plane] ?? 0) + 1;
      }
    }
    for (const skill of manifestSkills) {
      if (!Object.hasOwn(assignments, skill)) {
        fail(errors, "skill planes", `manifest.json.skills entry '${skill}' is not assigned to a plane`);
      }
    }
  }

  const packs = manifest.projection_packs;
  if (!packs || Array.isArray(packs) || typeof packs !== "object") {
    fail(errors, "projection packs", "manifest.json.projection_packs must exist and be an object");
    return checks;
  }
  for (const name of Object.keys(packs)) {
    if (!REQUIRED_PROJECTION_PACKS.includes(name)) {
      fail(errors, "projection packs", `manifest.json.projection_packs contains unsupported pack '${name}'`);
    }
  }
  for (const name of REQUIRED_PROJECTION_PACKS) {
    const pack = packs[name];
    const label = `manifest.json.projection_packs.${name}`;
    if (!pack || Array.isArray(pack) || typeof pack !== "object") {
      fail(errors, "projection packs", `${label} must exist and be an object`);
      continue;
    }
    const planes = Array.isArray(pack.planes) ? pack.planes : [];
    const skills = Array.isArray(pack.skills) ? pack.skills : [];
    if (typeof pack.description !== "string" || pack.description.length === 0) {
      fail(errors, "projection packs", `${label}.description must be a non-empty string`);
    }
    if (!Array.isArray(pack.planes) || planes.some((plane) => !SKILL_PLANE_SET.has(plane))) {
      fail(errors, "projection packs", `${label}.planes must contain only execution, knowledge, or control`);
    }
    if (!Array.isArray(pack.skills)) {
      fail(errors, "projection packs", `${label}.skills must be an array`);
    }
    if (pack.knowledge_write_policy !== "explicit_only") {
      fail(errors, "projection packs", `${label}.knowledge_write_policy must be explicit_only`);
    }
    const duplicateSkills = skills.filter((skill, index) => skills.indexOf(skill) !== index);
    if (duplicateSkills.length > 0) {
      fail(errors, "projection packs", `${label}.skills contains duplicate entries: ${[...new Set(duplicateSkills)].join(", ")}`);
    }
    for (const skill of skills) {
      if (!manifestSkillSet.has(skill)) {
        fail(errors, "projection packs", `${label}.skills references unknown skill '${skill}'`);
        continue;
      }
      const plane = assignments?.[skill];
      if (SKILL_PLANE_SET.has(plane) && !planes.includes(plane)) {
        fail(errors, "projection packs", `${label} includes '${skill}' but does not declare plane '${plane}'`);
      }
    }
    if (name === "daily_delivery" && planes.includes("knowledge")) {
      fail(errors, "projection packs", `${label} must omit the knowledge plane`);
    }
    if (name === "organizational_intelligence") {
      const missing = manifestSkills.filter((skill) => !skills.includes(skill));
      if (missing.length > 0) {
        fail(errors, "projection packs", `${label} must include every manifest skill; missing: ${missing.join(", ")}`);
      }
      for (const plane of SKILL_PLANES) {
        if (!planes.includes(plane)) fail(errors, "projection packs", `${label}.planes must include '${plane}'`);
      }
    }
    checks.projectionPacks.push({ name, planes, skillCount: skills.length });
  }

  const transitions = manifest.routing?.cross_plane_transitions;
  if (!Array.isArray(transitions)) {
    fail(errors, "skill planes", "manifest.json.routing.cross_plane_transitions must be an array");
    return checks;
  }
  const transitionIds = new Set();
  for (const [index, transition] of transitions.entries()) {
    const label = `manifest.json.routing.cross_plane_transitions[${index}]`;
    if (!transition || Array.isArray(transition) || typeof transition !== "object") {
      fail(errors, "skill planes", `${label} must be an object`);
      continue;
    }
    if (typeof transition.id !== "string" || transition.id.length === 0 || transitionIds.has(transition.id)) {
      fail(errors, "skill planes", `${label}.id must be a unique non-empty string`);
    } else transitionIds.add(transition.id);
    for (const field of ["from", "to"]) {
      if (!SKILL_PLANE_SET.has(transition[field])) fail(errors, "skill planes", `${label}.${field} must be a valid plane`);
    }
    if (transition.from === transition.to) {
      fail(errors, "skill planes", `${label} must cross between different planes`);
    }
    for (const field of ["trigger", "evidence_boundary", "owner", "stop_condition"]) {
      if (typeof transition[field] !== "string" || transition[field].length === 0) {
        fail(errors, "skill planes", `${label}.${field} must be a non-empty string`);
      }
    }
    validateRouteReference(root, manifest, transition.destination, `${label}.destination`, errors);
    if (manifestSkillSet.has(transition.destination) && assignments?.[transition.destination] !== transition.to) {
      fail(errors, "skill planes", `${label}.destination '${transition.destination}' belongs to '${assignments?.[transition.destination] ?? "unassigned"}', not '${transition.to}'`);
    }
    checks.crossPlaneTransitions.push(transition.id ?? `index:${index}`);
  }
  if (manifest.name === "agent-spectrum-kernel") {
    const routerPaths = ["skills/operating-mode-router/SKILL.md", "skills/skill-router/SKILL.md"];
    checks.capabilityGate = routerPaths.every((path) => {
      const text = existsSync(resolve(root, path)) ? readFileSync(resolve(root, path), "utf8") : "";
      return text.includes("selected_skills") && text.includes("capability_missing") && text.includes("organizational") && (text.includes("Do not infer") || text.includes("Never infer"));
    });
    if (!checks.capabilityGate) {
      fail(errors, "skill planes", "entry routers must fail closed with capability_missing when selected_skills omits a route");
    }
    if (transitions.length === 0) fail(errors, "skill planes", "canonical routing must define cross-plane transitions");
  }
  return checks;
}

function validateRoutingManifest(root, manifest, errors) {
  const checks = {
    present: false,
    taskClasses: [],
    operatingModes: [],
    defaultRoutes: [],
    routeOverridePreserved: false,
    riskGateHardStopLimited: false,
    unsupportedCapabilityDowngrade: false,
    adapterCapabilityGate: false,
  };
  if (!manifest) {
    return checks;
  }

  const routing = manifest.routing;
  if (!routing || Array.isArray(routing) || typeof routing !== "object") {
    fail(errors, "routing manifest", "manifest.json.routing must exist and be an object");
    return checks;
  }
  checks.present = true;

  if (routing.schema_version !== 1) {
    fail(errors, "routing manifest", "manifest.json.routing.schema_version must be 1");
  }
  if (routing.enforcement_model !== "default_selection_and_validation") {
    fail(errors, "routing manifest", "manifest.json.routing.enforcement_model must be default_selection_and_validation");
  }

  validateRoutingTaskClasses(root, manifest, routing, checks, errors);
  validateRoutingOperatingModes(root, manifest, routing, checks, errors);
  validateRoutingDefaultRoutes(root, manifest, routing, checks, errors);
  validateRoutingCapabilityGate(routing, checks, errors);
  validateRoutingRiskGate(root, manifest, routing, checks, errors);
  validateRoutingOverride(routing, checks, errors);
  validateRoutingAdapterDowngrade(root, routing, checks, errors);

  return checks;
}

function validateRoutingCapabilityGate(routing, checks, errors) {
  const gate = routing.adapter_capability_gate;
  const expectedPaths = [".agent-spectrum-kernel/claude-install-state.json", ".agent-spectrum-kernel/codex-install-state.json"];
  checks.adapterCapabilityGate = Boolean(
    gate &&
    Array.isArray(gate.state_paths) && expectedPaths.every((path) => gate.state_paths.includes(path)) &&
    gate.availability_field === "selected_skills" &&
    gate.physical_discovery_field === "installed_skills" &&
    gate.missing_status === "capability_missing" &&
    gate.missing_route_policy === "stop_without_inference" &&
    gate.daily_upgrade_profile === "organizational"
  );
  if (!checks.adapterCapabilityGate) {
    fail(errors, "routing manifest", "manifest.json.routing.adapter_capability_gate must fail closed from adapter selected_skills and distinguish installed_skills");
  }
}

function validateRoutingTaskClasses(root, manifest, routing, checks, errors) {
  const taskClasses = routing.task_classes;
  if (!taskClasses || Array.isArray(taskClasses) || typeof taskClasses !== "object") {
    fail(errors, "routing manifest", "manifest.json.routing.task_classes must be an object");
    return;
  }

  const keys = Object.keys(taskClasses).sort();
  for (const taskClass of keys) {
    if (!TASK_CLASSES.includes(taskClass)) {
      fail(errors, "routing manifest", `manifest.json.routing.task_classes contains unknown task class '${taskClass}'`);
      continue;
    }
    const entry = taskClasses[taskClass];
    checks.taskClasses.push(taskClass);
    validateRouteReference(root, manifest, entry?.default_route, `manifest.json.routing.task_classes.${taskClass}.default_route`, errors);
    if (taskClass === "risk-gated") {
      if (entry?.required_gate !== "risk-gate") {
        fail(errors, "routing manifest", "manifest.json.routing.task_classes.risk-gated.required_gate must be risk-gate");
      }
      if (entry?.override_allowed !== false) {
        fail(errors, "routing manifest", "manifest.json.routing.task_classes.risk-gated.override_allowed must be false");
      }
    }
  }
  for (const taskClass of TASK_CLASSES) {
    if (!Object.hasOwn(taskClasses, taskClass)) {
      fail(errors, "routing manifest", `manifest.json.routing.task_classes is missing '${taskClass}'`);
    }
  }
}

function validateRoutingOperatingModes(root, manifest, routing, checks, errors) {
  const modes = routing.operating_modes;
  if (!modes || Array.isArray(modes) || typeof modes !== "object") {
    fail(errors, "routing manifest", "manifest.json.routing.operating_modes must be an object");
    return;
  }

  for (const mode of Object.keys(modes).sort()) {
    if (!OPERATING_MODES.includes(mode)) {
      fail(errors, "routing manifest", `manifest.json.routing.operating_modes contains unknown mode '${mode}'`);
      continue;
    }
    const entry = modes[mode];
    checks.operatingModes.push(mode);
    if (!Object.hasOwn(manifest.skill_groups ?? {}, entry?.skill_group ?? "")) {
      fail(errors, "routing manifest", `manifest.json.routing.operating_modes.${mode}.skill_group references unknown skill group '${entry?.skill_group ?? "missing"}'`);
    }
    validateRouteReference(root, manifest, entry?.default_route, `manifest.json.routing.operating_modes.${mode}.default_route`, errors);
    if (entry?.secondary_routes !== undefined) {
      if (!Array.isArray(entry.secondary_routes)) {
        fail(errors, "routing manifest", `manifest.json.routing.operating_modes.${mode}.secondary_routes must be an array when present`);
      } else {
        validateRouteReference(root, manifest, entry.secondary_routes, `manifest.json.routing.operating_modes.${mode}.secondary_routes`, errors);
      }
    }
  }
  for (const mode of OPERATING_MODES) {
    if (!Object.hasOwn(modes, mode)) {
      fail(errors, "routing manifest", `manifest.json.routing.operating_modes is missing '${mode}'`);
    }
  }
}

function validateRoutingDefaultRoutes(root, manifest, routing, checks, errors) {
  if (!Array.isArray(routing.default_routes)) {
    fail(errors, "routing manifest", "manifest.json.routing.default_routes must be an array");
    return;
  }

  const ids = new Set();
  for (const [index, route] of routing.default_routes.entries()) {
    const label = `manifest.json.routing.default_routes[${index}]`;
    if (!route || Array.isArray(route) || typeof route !== "object") {
      fail(errors, "routing manifest", `${label} must be an object`);
      continue;
    }
    if (typeof route.id !== "string" || route.id.length === 0) {
      fail(errors, "routing manifest", `${label}.id must be a non-empty string`);
    } else if (ids.has(route.id)) {
      fail(errors, "routing manifest", `${label}.id duplicates '${route.id}'`);
    } else {
      ids.add(route.id);
    }
    if (route.task_class && !TASK_CLASSES.includes(route.task_class)) {
      fail(errors, "routing manifest", `${label}.task_class references unknown task class '${route.task_class}'`);
    }
    validateRouteReference(root, manifest, route.primary, `${label}.primary`, errors);
    validateRouteReference(root, manifest, route.secondary ?? [], `${label}.secondary`, errors);
    checks.defaultRoutes.push(route.id ?? `index:${index}`);
  }
}

function validateRoutingRiskGate(root, manifest, routing, checks, errors) {
  const riskGate = routing.risk_gate;
  if (!riskGate || Array.isArray(riskGate) || typeof riskGate !== "object") {
    fail(errors, "routing manifest", "manifest.json.routing.risk_gate must be an object");
    return;
  }
  validateRouteReference(root, manifest, riskGate.required_route, "manifest.json.routing.risk_gate.required_route", errors);
  if (!Array.isArray(riskGate.hard_stop_surfaces)) {
    fail(errors, "routing manifest", "manifest.json.routing.risk_gate.hard_stop_surfaces must be an array");
    return;
  }
  const invalid = riskGate.hard_stop_surfaces.filter((surface) => !APPROVAL_REQUIRED_SURFACE_IDS.has(surface));
  if (invalid.length > 0) {
    fail(errors, "routing manifest", `manifest.json.routing.risk_gate.hard_stop_surfaces contains non-AGENTS approval-required surfaces: ${invalid.join(", ")}`);
  } else {
    checks.riskGateHardStopLimited = true;
  }
  if (riskGate.read_only_investigation_allowed !== true || riskGate.local_verification_allowed !== true) {
    fail(errors, "routing manifest", "manifest.json.routing.risk_gate must allow read-only investigation and local verification");
  }
}

function validateRoutingOverride(routing, checks, errors) {
  const override = routing.route_override;
  if (!override || Array.isArray(override) || typeof override !== "object") {
    fail(errors, "routing manifest", "manifest.json.routing.route_override must be an object");
    return;
  }
  checks.routeOverridePreserved = override.allowed === true && override.requires_reason === true;
  if (!checks.routeOverridePreserved) {
    fail(errors, "routing manifest", "manifest.json.routing.route_override must keep overrides allowed and require a reason");
  }
  if (!Array.isArray(override.not_allowed_for_required_gates) || !override.not_allowed_for_required_gates.includes("risk-gate")) {
    fail(errors, "routing manifest", "manifest.json.routing.route_override.not_allowed_for_required_gates must include risk-gate");
  }
}

function validateRoutingAdapterDowngrade(root, routing, checks, errors) {
  const downgrade = routing.unsupported_adapter_capability;
  if (!downgrade || Array.isArray(downgrade) || typeof downgrade !== "object") {
    fail(errors, "routing manifest", "manifest.json.routing.unsupported_adapter_capability must be an object");
    return;
  }
  if (downgrade.source !== "docs/adapter-capability-matrix.md" || !existsSync(resolve(root, downgrade.source))) {
    fail(errors, "routing manifest", "manifest.json.routing.unsupported_adapter_capability.source must reference docs/adapter-capability-matrix.md");
  }
  checks.unsupportedCapabilityDowngrade =
    downgrade.unknown_status === "downgrade_to_unknown" &&
    downgrade.unsupported_status === "downgrade_to_unsupported" &&
    downgrade.projected_status === "claim_projection_only" &&
    downgrade.runtime_detected_status === "claim_runtime_detection_only" &&
    downgrade.executed_status === "claim_execution_only" &&
    downgrade.behavior_verified_status === "claim_behavior_verified";
  if (!checks.unsupportedCapabilityDowngrade) {
    fail(errors, "routing manifest", "manifest.json.routing.unsupported_adapter_capability must preserve adapter capability downgrades");
  }
}

function validateRouteReference(root, manifest, reference, label, errors) {
  if (Array.isArray(reference)) {
    for (const [index, item] of reference.entries()) {
      validateRouteReference(root, manifest, item, `${label}[${index}]`, errors);
    }
    return;
  }
  if (reference && typeof reference === "object") {
    for (const key of ["skill", "gate", "route", "path"]) {
      if (Object.hasOwn(reference, key)) {
        validateRouteReference(root, manifest, reference[key], `${label}.${key}`, errors);
      }
    }
    if (Array.isArray(reference.skills)) {
      validateRouteReference(root, manifest, reference.skills, `${label}.skills`, errors);
    }
    return;
  }
  if (typeof reference !== "string" || reference.length === 0) {
    fail(errors, "routing manifest", `${label} must be a non-empty route reference`);
    return;
  }
  if (["kernel", "external_operation", "manual_routine"].includes(reference)) {
    return;
  }
  const pathMatch = reference.match(/^skills\/([^/]+)\/SKILL\.md$/);
  const skill = pathMatch ? pathMatch[1] : reference;
  if (!Array.isArray(manifest.skills) || !manifest.skills.includes(skill)) {
    fail(errors, "routing manifest", `${label} references unknown skill '${reference}'`);
    return;
  }
  if (!existsSync(resolve(root, "skills", skill, "SKILL.md"))) {
    fail(errors, "routing manifest", `${label} references missing skill path: skills/${skill}/SKILL.md`);
  }
}

function validateManifestPaths(root, manifest, errors) {
  if (!manifest) {
    return;
  }

  for (const key of ["kernel", "copy_paste_kernel"]) {
    if (typeof manifest[key] !== "string") {
      fail(errors, "paths", `manifest.json.${key} must be a path string`);
      continue;
    }
    if (!existsSync(resolve(root, manifest[key]))) {
      fail(errors, "paths", `manifest.json.${key} path does not exist: ${manifest[key]}`);
    }
  }

  for (const key of ["docs", "examples", "schemas", "adapters"]) {
    if (!Array.isArray(manifest[key])) {
      continue;
    }
    for (const path of manifest[key]) {
      if (!existsSync(resolve(root, path))) {
        fail(errors, "paths", `manifest.json.${key} path does not exist: ${path}`);
      }
    }
  }
}

function readClaimEvidenceSchema(root, path, errors) {
  const absolutePath = resolve(root, path);
  if (!existsSync(absolutePath)) {
    fail(errors, "claim evidence status", `required claim evidence schema is missing: ${path}`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(absolutePath, "utf8"));
  } catch (error) {
    fail(errors, "claim evidence status", `${path} is not valid JSON: ${error.message}`);
    return null;
  }
}

export function inspectClaimEvidencePluginProjection(root) {
  const issues = [];
  const projection = CLAIM_EVIDENCE_PLUGIN_PROJECTION.map(({ canonical, packaged }) => {
    const canonicalPath = resolve(root, canonical);
    const packagedPath = resolve(root, packaged);
    const ok = existsSync(canonicalPath) && existsSync(packagedPath) && readFileSync(canonicalPath).equals(readFileSync(packagedPath));
    if (!ok) issues.push(`Claude plugin projection must be byte-identical to ${canonical}: ${packaged}`);
    return { canonical, packaged, ok };
  });
  const readPluginSkill = (name) => {
    const path = `adapters/claude-code/plugin/skills/${name}/SKILL.md`;
    if (!existsSync(resolve(root, path))) {
      issues.push(`Claude plugin claim entry point is missing: ${path}`);
      return "";
    }
    return readFileSync(resolve(root, path), "utf8");
  };
  const requiredTokens = [
    ["review-pr", ["${CLAUDE_PLUGIN_ROOT}/contracts/claim-evidence-status-contract.md", "${CLAUDE_PLUGIN_ROOT}/schemas/claim-evidence-status.schema.json", "high_stakes_readiness", "formal_ledger", "/ai-skills:evidence-ledger"]],
    ["adoption-report", ["multiple_material_claims", "formal_ledger", "/ai-skills:evidence-ledger"]],
    ["ledger-refresh", ["inline by default", "stable_claim_ids", "only when an observed closed trigger", "installation alone is not activation"]],
    ["implementation-context-check", ["ask.claim-evidence-status@1.0.0", "inline", "Do not activate", "only a closed formal-audit trigger"]],
  ];
  for (const [name, tokens] of requiredTokens) {
    const content = readPluginSkill(name);
    for (const token of tokens) if (!content.includes(token)) issues.push(`Claude plugin ${name} must preserve claim routing token: ${token}`);
  }
  const evidencePlugin = readPluginSkill("evidence-ledger");
  if (!evidencePlugin.includes("${CLAUDE_PLUGIN_ROOT}/scripts/claim-evidence-status.mjs")) {
    issues.push("Claude plugin evidence-ledger must resolve the bundled legacy normalizer through CLAUDE_PLUGIN_ROOT");
  }
  return { issues, projection };
}

function validateClaimEvidenceStatusContract(root, manifest, errors) {
  const schema = readClaimEvidenceSchema(root, CLAIM_EVIDENCE_SCHEMA_PATH, errors);
  if (!schema) return;

  const metadata = schema["x-ask-contract"];
  if (JSON.stringify(schema.enum) !== JSON.stringify(CANONICAL_CLAIM_EVIDENCE_STATUSES)) {
    fail(errors, "claim evidence status", "canonical schema enum must be exactly Verified, Supported, Hypothesis, Unknown, Falsified");
  }
  if (
    metadata?.id !== "ask.claim-evidence-status" ||
    metadata?.revision !== "1.0.0" ||
    metadata?.ref !== "ask.claim-evidence-status@1.0.0" ||
    metadata?.inline_default !== true
  ) {
    fail(errors, "claim evidence status", "contract identity, revision, ref, and inline_default must remain ask.claim-evidence-status@1.0.0 with inline_default=true");
  }
  if (
    metadata?.formal_ledger?.contract !== "evidence-ledger" ||
    metadata?.formal_ledger?.direct_trigger_id !== "formal_claim_audit_required" ||
    JSON.stringify(metadata?.formal_ledger?.trigger_ids) !== JSON.stringify(FORMAL_CLAIM_EVIDENCE_TRIGGER_IDS)
  ) {
    fail(errors, "claim evidence status", "formal Evidence Ledger routing must use the closed five-trigger contract");
  }
  if (JSON.stringify(schema.$defs?.lowercase_status?.enum) !== JSON.stringify(CANONICAL_CLAIM_EVIDENCE_STATUSES.map((status) => status.toLowerCase()))) {
    fail(errors, "claim evidence status", "lowercase compatibility statuses must mirror the canonical five-status order");
  }
  if (JSON.stringify(schema.$defs?.lowercase_observation_status?.enum) !== JSON.stringify(["verified", "supported", "unknown"])) {
    fail(errors, "claim evidence status", "Asset observation compatibility must preserve the existing verified, supported, unknown subset");
  }

  if (manifest?.name === "agent-spectrum-kernel") {
    if (!Array.isArray(manifest.schemas) || !manifest.schemas.includes(CLAIM_EVIDENCE_SCHEMA_PATH)) {
      fail(errors, "claim evidence status", `manifest.json.schemas must include ${CLAIM_EVIDENCE_SCHEMA_PATH}`);
    }
    for (const path of [CLAIM_EVIDENCE_CONTRACT_DOC_PATH, CLAIM_EVIDENCE_ADR_PATH]) {
      if (!Array.isArray(manifest.docs) || !manifest.docs.includes(path)) {
        fail(errors, "claim evidence status", `manifest.json.docs must include ${path}`);
      }
    }
  }

  const validateRef = (path, value, expectedRef, label) => {
    if (value?.$ref !== expectedRef || Object.hasOwn(value ?? {}, "enum")) {
      fail(errors, "claim evidence status", `${path} ${label} must reference ${expectedRef} without copying an enum`);
    }
  };

  for (const path of DIRECT_CLAIM_EVIDENCE_SCHEMA_CONSUMERS) {
    const consumer = readClaimEvidenceSchema(root, path, errors);
    if (consumer) {
      validateRef(path, consumer.properties?.evidence_status, "claim-evidence-status.schema.json", "evidence_status");
      for (const field of CLAIM_EVIDENCE_SEPARATION_REQUIREMENTS[path]) {
        if (!consumer.properties?.[field] || !consumer.required?.includes(field)) {
          fail(errors, "claim evidence status", `${path} must define and require separated field ${field}`);
        }
      }
    }
  }
  const improvement = readClaimEvidenceSchema(root, "schemas/improvement-ledger-entry.schema.json", errors);
  if (improvement) validateRef("schemas/improvement-ledger-entry.schema.json", improvement.properties?.evidence?.properties?.status, "claim-evidence-status.schema.json", "evidence.status");
  const epicAdmission = readClaimEvidenceSchema(root, "schemas/epic-admission-decision.schema.json", errors);
  if (epicAdmission) validateRef("schemas/epic-admission-decision.schema.json", epicAdmission.$defs?.evidenceStatus, "claim-evidence-status.schema.json#/$defs/lowercase_status", "$defs.evidenceStatus");
  const assetRecord = readClaimEvidenceSchema(root, "schemas/asset-record.schema.json", errors);
  if (assetRecord) validateRef("schemas/asset-record.schema.json", assetRecord.$defs?.evidenceStatus, "claim-evidence-status.schema.json#/$defs/lowercase_observation_status", "$defs.evidenceStatus");

  if (manifest?.name === "agent-spectrum-kernel") {
    const plugin = inspectClaimEvidencePluginProjection(root);
    for (const issue of plugin.issues) fail(errors, "claim evidence status", issue);
    for (const { packaged } of CLAIM_EVIDENCE_PLUGIN_PROJECTION) {
      if (!Array.isArray(manifest.adapters) || !manifest.adapters.includes(packaged)) {
        fail(errors, "claim evidence status", `manifest.json.adapters must include Claude plugin claim projection ${packaged}`);
      }
    }
  }
}

function readVerificationProofPolicyJson(root, path, issues) {
  const absolutePath = resolve(root, path);
  if (!existsSync(absolutePath)) {
    issues.push(`required verification proof policy path is missing: ${path}`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(absolutePath, "utf8"));
  } catch (error) {
    issues.push(`${path} is not valid JSON: ${error.message}`);
    return null;
  }
}

export function inspectVerificationProofPolicyContract(root, manifest = null) {
  const issues = [];
  const requiredPaths = [
    ...VERIFICATION_PROOF_POLICY_MANIFEST_PATHS.docs,
    ...VERIFICATION_PROOF_POLICY_MANIFEST_PATHS.schemas,
    ...VERIFICATION_PROOF_POLICY_MANIFEST_PATHS.adapters,
    "schemas/compact-profile-control-map.json",
    "scripts/installer-lifecycle.mjs",
    "scripts/ask-shared.mjs",
    "scripts/ask-sensors.mjs",
    "docs/adapter-runtime-migration.md",
    ".github/ask-automation/validation-plan.json",
    ".github/workflows/validate.yml",
    "docs/fixtures/adapter-cross-conformance.json",
    "docs/fixtures/adapter-runtime-profiles.json",
    ...VERIFICATION_PROOF_POLICY_RAW_PATH_PROJECTIONS,
    "adapters/codex/prompts/skill-verify.md",
  ];
  for (const path of requiredPaths) {
    if (!existsSync(resolve(root, path))) issues.push(`required verification proof policy path is missing: ${path}`);
  }

  const schema = readVerificationProofPolicyJson(root, VERIFICATION_PROOF_POLICY_SCHEMA_PATH, issues);
  const metadata = schema?.["x-ask-contract"];
  if (
    metadata?.id !== "ask.verification-proof-policy"
    || metadata?.revision !== "1.0.0"
    || metadata?.ref !== VERIFICATION_PROOF_POLICY_REF
  ) {
    issues.push(`verification proof policy identity must remain ${VERIFICATION_PROOF_POLICY_REF}`);
  }
  if (JSON.stringify(metadata?.paths) !== JSON.stringify(VERIFICATION_PROOF_PATHS)) {
    issues.push("verification proof policy paths must remain exactly compact_proof and formal_verification_contract");
  }
  if (JSON.stringify(metadata?.compact_eligibility_fact_ids) !== JSON.stringify(COMPACT_ELIGIBILITY_FACT_IDS)) {
    issues.push("verification proof policy compact eligibility facts differ from the canonical module");
  }
  if (JSON.stringify(metadata?.formal_trigger_ids) !== JSON.stringify(FORMAL_VERIFICATION_TRIGGER_IDS)) {
    issues.push("verification proof policy formal trigger IDs differ from the canonical module");
  }
  if (JSON.stringify(metadata?.protected_compact_claim_types) !== JSON.stringify(PROTECTED_COMPACT_CLAIM_TYPES)) {
    issues.push("verification proof policy protected compact claim types differ from the canonical module");
  }
  if (metadata?.compact_rendered_shape !== renderCompactProofShape()) {
    issues.push("verification proof policy Compact Proof shape differs from the canonical module");
  }
  if (metadata?.formal_path_absorbing !== true || metadata?.execution_evidence_owner_ref !== "docs/verification-evidence-contract.md") {
    issues.push("verification proof policy must keep formal absorbing and existing execution-evidence ownership");
  }
  const rootAlternatives = schema?.oneOf?.map((entry) => entry?.$ref) ?? [];
  if (JSON.stringify(rootAlternatives) !== JSON.stringify(["#/$defs/selection", "#/$defs/compactProof", "#/$defs/transition"])) {
    issues.push("verification proof policy schema root alternatives must remain selection, Compact Proof, and transition only");
  }

  const fixture = readVerificationProofPolicyJson(root, VERIFICATION_PROOF_POLICY_FIXTURE_PATH, issues);
  if (fixture) {
    if (fixture.policy_ref !== VERIFICATION_PROOF_POLICY_REF) issues.push(`verification proof fixture policy_ref must be ${VERIFICATION_PROOF_POLICY_REF}`);
    if (fixture.compact_rendered_shape !== renderCompactProofShape()) issues.push("verification proof fixture Compact Proof shape differs from the canonical module");
    if (JSON.stringify(fixture.closed_sets?.compact_eligibility_fact_ids) !== JSON.stringify(COMPACT_ELIGIBILITY_FACT_IDS)) issues.push("verification proof fixture compact eligibility facts differ from the canonical module");
    if (JSON.stringify(fixture.closed_sets?.formal_trigger_ids) !== JSON.stringify(FORMAL_VERIFICATION_TRIGGER_IDS)) issues.push("verification proof fixture formal trigger IDs differ from the canonical module");
    if (JSON.stringify(fixture.closed_sets?.protected_compact_claim_types) !== JSON.stringify(PROTECTED_COMPACT_CLAIM_TYPES)) issues.push("verification proof fixture protected compact claim types differ from the canonical module");

    if (fixture.size_proxy?.formal_baseline_path !== VERIFICATION_PROOF_FORMAL_BASELINE_PATH) {
      issues.push(`verification proof fixture formal baseline must remain ${VERIFICATION_PROOF_FORMAL_BASELINE_PATH}`);
    } else if (existsSync(resolve(root, VERIFICATION_PROOF_FORMAL_BASELINE_PATH))) {
      const compactBytes = Buffer.byteLength(renderCompactProofShape(), "utf8");
      const formalBytes = readFileSync(resolve(root, VERIFICATION_PROOF_FORMAL_BASELINE_PATH)).byteLength;
      const maximumRatio = fixture.size_proxy?.maximum_compact_ratio;
      if (
        fixture.size_proxy?.compact_expected_bytes !== compactBytes
        || fixture.size_proxy?.formal_expected_bytes !== formalBytes
        || typeof maximumRatio !== "number"
        || compactBytes > formalBytes * maximumRatio
      ) {
        issues.push("verification proof artifact-size proxy does not match the checked-in Compact Proof and formal baseline bytes");
      }
    }

    const promptProxy = fixture.size_proxy?.generated_localized_prompt;
    const expectedPromptBaseline = "docs/fixtures/codex-pre-compact-prompts/skill-verify.md";
    if (
      promptProxy?.baseline_path !== expectedPromptBaseline
      || promptProxy?.candidate_adapter_id !== "codex"
      || promptProxy?.candidate_profile_id !== "codex-verification-compact-v1"
      || promptProxy?.candidate_prompt_name !== "skill-verify.md"
    ) {
      issues.push("verification proof generated-prompt proxy must bind the immutable Codex verification baseline and current verification profile");
    } else if (existsSync(resolve(root, expectedPromptBaseline))) {
      const baselineBytes = readFileSync(resolve(root, expectedPromptBaseline));
      const baselineDigest = createHash("sha256").update(baselineBytes).digest("hex");
      if (baselineBytes.byteLength !== promptProxy.baseline_expected_bytes || baselineDigest !== promptProxy.baseline_sha256) {
        issues.push("verification proof generated-prompt baseline bytes or digest are stale");
      }
    } else {
      issues.push(`required verification proof policy path is missing: ${expectedPromptBaseline}`);
    }

    const runtimeProfiles = readVerificationProofPolicyJson(root, "docs/fixtures/adapter-runtime-profiles.json", issues);
    const runtimeCodex = runtimeProfiles?.profiles?.find(({ adapter_id }) => adapter_id === promptProxy?.candidate_adapter_id);
    const runtimePrompt = runtimeCodex?.rendering?.compact_profiles?.find(({ profile_id }) => profile_id === promptProxy?.candidate_profile_id);
    if (
      runtimePrompt?.prompt_name !== promptProxy?.candidate_prompt_name
      || runtimePrompt?.rendered_bytes !== promptProxy?.candidate_expected_bytes
      || runtimePrompt?.rendered_sha256 !== `sha256:${promptProxy?.candidate_sha256}`
    ) {
      issues.push("verification proof generated localized prompt bytes or digest do not match the runtime fixture");
    }
  }

  const controlMap = readVerificationProofPolicyJson(root, "schemas/compact-profile-control-map.json", issues);
  const verificationControl = controlMap?.controls?.verification;
  if (
    verificationControl?.proof_policy_ref !== VERIFICATION_PROOF_POLICY_REF
    || verificationControl?.proof_policy_schema_ref !== VERIFICATION_PROOF_POLICY_SCHEMA_PATH
    || verificationControl?.proof_path_selected_before_implementation_claim !== true
    || verificationControl?.compact_to_formal_upgrade_required !== true
  ) {
    issues.push("compact profile verification control must project the canonical policy ref, schema, pre-claim selection, and compact-to-formal upgrade");
  }

  if (existsSync(resolve(root, "scripts/installer-lifecycle.mjs"))) {
    const installer = readFileSync(resolve(root, "scripts/installer-lifecycle.mjs"), "utf8");
    for (const path of VERIFICATION_PROOF_POLICY_CORE_ASSETS) {
      if (!installer.includes(`"${path}"`)) issues.push(`core immutable contract assets must include ${path}`);
    }
  }

  for (const path of VERIFICATION_PROOF_POLICY_RAW_PATH_PROJECTIONS) {
    if (!existsSync(resolve(root, path))) continue;
    const text = readFileSync(resolve(root, path), "utf8");
    const generatedClaudeTemplate = path.startsWith("adapters/claude-code/") && text.includes("{{ASK_COMPACT_CONTROLS}}");
    const tokens = generatedClaudeTemplate
      ? (path.endsWith("skill-verify.md") ? VERIFICATION_PROOF_PATHS : [])
      : [VERIFICATION_PROOF_POLICY_REF, ...VERIFICATION_PROOF_PATHS];
    if (generatedClaudeTemplate && (text.match(/\{\{ASK_COMPACT_CONTROLS\}\}/gu) ?? []).length !== 1) {
      issues.push(`${path} must contain exactly one generated compact-control placeholder`);
    }
    for (const token of tokens) {
      if (!text.includes(token)) issues.push(`${path} must project verification proof policy token: ${token}`);
    }
  }
  if (existsSync(resolve(root, "adapters/codex/prompts/skill-verify.md"))) {
    const codexVerify = readFileSync(resolve(root, "adapters/codex/prompts/skill-verify.md"), "utf8");
    for (const token of [...VERIFICATION_PROOF_PATHS, "Proof:"]) {
      if (!codexVerify.includes(token)) issues.push(`adapters/codex/prompts/skill-verify.md must preserve verification proof token: ${token}`);
    }
  }
  if (existsSync(resolve(root, "docs/fixtures/adapter-cross-conformance.json"))) {
    const profiles = readFileSync(resolve(root, "docs/fixtures/adapter-cross-conformance.json"), "utf8");
    for (const token of [VERIFICATION_PROOF_POLICY_REF, ...VERIFICATION_PROOF_PATHS]) {
      if (!profiles.includes(token)) issues.push(`adapter cross-conformance fixture must project verification proof policy token: ${token}`);
    }
  }

  if (existsSync(resolve(root, "scripts/ask-shared.mjs"))) {
    const shared = readFileSync(resolve(root, "scripts/ask-shared.mjs"), "utf8");
    if (!shared.includes('exactlyOneOfSections: ["Proof:", "Verification Contract:"]')) {
      issues.push("ASK shared verification output must require exactly one Compact Proof or Verification Contract section");
    }
  }
  if (existsSync(resolve(root, "scripts/ask-sensors.mjs"))) {
    const sensors = readFileSync(resolve(root, "scripts/ask-sensors.mjs"), "utf8");
    if (!sensors.includes('"Proof:"') || !sensors.includes("exactlyOneOfSections")) {
      issues.push("ASK sensors must recognize and enforce the exclusive Compact Proof output section");
    }
  }

  const validationPlan = readVerificationProofPolicyJson(root, ".github/ask-automation/validation-plan.json", issues);
  const policyCommand = validationPlan?.commands?.find((command) => command.id === "verification_proof_policy");
  if (JSON.stringify(policyCommand?.argv) !== JSON.stringify(["node", VERIFICATION_PROOF_POLICY_TEST_PATH])) {
    issues.push("immutable validation plan must run the verification proof policy contract test");
  }
  if (existsSync(resolve(root, ".github/workflows/validate.yml"))) {
    const workflow = readFileSync(resolve(root, ".github/workflows/validate.yml"), "utf8");
    if (!workflow.includes(`node ${VERIFICATION_PROOF_POLICY_TEST_PATH}`)) issues.push("repository workflow must run the verification proof policy contract test");
  }

  if (existsSync(resolve(root, "docs/adapter-runtime-migration.md"))) {
    const migration = readFileSync(resolve(root, "docs/adapter-runtime-migration.md"), "utf8");
    for (const token of [VERIFICATION_PROOF_POLICY_REF, "formal-only", "does not downgrade", "97-byte", "287-byte"]) {
      if (!migration.includes(token)) issues.push(`adapter runtime migration must preserve verification proof migration token: ${token}`);
    }
  }

  if (manifest) {
    for (const [key, paths] of Object.entries(VERIFICATION_PROOF_POLICY_MANIFEST_PATHS)) {
      for (const path of paths) {
        if (!Array.isArray(manifest[key]) || !manifest[key].includes(path)) issues.push(`manifest.json.${key} must include ${path}`);
      }
    }
  }

  const promptSize = fixture?.size_proxy?.generated_localized_prompt;
  return {
    issues,
    policyRef: metadata?.ref ?? "missing",
    pathCount: Array.isArray(metadata?.paths) ? metadata.paths.length : 0,
    compactEligibilityFactCount: Array.isArray(metadata?.compact_eligibility_fact_ids) ? metadata.compact_eligibility_fact_ids.length : 0,
    formalTriggerCount: Array.isArray(metadata?.formal_trigger_ids) ? metadata.formal_trigger_ids.length : 0,
    protectedCompactClaimCount: Array.isArray(metadata?.protected_compact_claim_types) ? metadata.protected_compact_claim_types.length : 0,
    compactBytes: fixture?.size_proxy?.compact_expected_bytes ?? "unknown",
    formalBaselineBytes: fixture?.size_proxy?.formal_expected_bytes ?? "unknown",
    generatedPromptBytes: promptSize?.candidate_expected_bytes ?? "unknown",
    generatedPromptBaselineBytes: promptSize?.baseline_expected_bytes ?? "unknown",
    generatedPromptByteDelta: Number.isInteger(promptSize?.candidate_expected_bytes) && Number.isInteger(promptSize?.baseline_expected_bytes)
      ? promptSize.candidate_expected_bytes - promptSize.baseline_expected_bytes
      : "unknown",
  };
}

function validateVerificationProofPolicyContract(root, manifest, errors) {
  if (manifest?.name !== "agent-spectrum-kernel") {
    return {
      active: false,
      valid: true,
      policyRef: "not applicable",
      pathCount: 0,
      compactEligibilityFactCount: 0,
      formalTriggerCount: 0,
      protectedCompactClaimCount: 0,
      compactBytes: "not applicable",
      formalBaselineBytes: "not applicable",
      generatedPromptBytes: "not applicable",
      generatedPromptBaselineBytes: "not applicable",
      generatedPromptByteDelta: "not applicable",
    };
  }
  const result = inspectVerificationProofPolicyContract(root, manifest);
  for (const issue of result.issues) fail(errors, "verification proof policy", issue);
  return { active: true, valid: result.issues.length === 0, ...result };
}

function validateExecutionEnvelope(root, manifest, errors) {
  const active = manifest?.name === "agent-spectrum-kernel";
  const checks = {
    active,
    contractPresent: existsSync(resolve(root, EXECUTION_ENVELOPE_DOC_PATH)),
    schemaListed: Array.isArray(manifest?.schemas) && manifest.schemas.includes("schemas/execution-envelope.schema.json"),
    recordSchemaListed: Array.isArray(manifest?.schemas) && manifest.schemas.includes("schemas/execution-envelope-record.schema.json"),
    runnerResultSchemaListed: Array.isArray(manifest?.schemas) && manifest.schemas.includes("schemas/codex-runner-result.schema.json"),
    docListed: Array.isArray(manifest?.docs) && manifest.docs.includes(EXECUTION_ENVELOPE_DOC_PATH),
    pluginProjection: [],
    sessionState: false,
    skills: [],
    adapters: [],
  };

  if (!active) {
    return checks;
  }

  if (!checks.contractPresent) {
    fail(errors, "execution envelope", `canonical contract is missing: ${EXECUTION_ENVELOPE_DOC_PATH}`);
  } else {
    const contract = readFileSync(resolve(root, EXECUTION_ENVELOPE_DOC_PATH), "utf8");
    for (const phrase of ["route", "evidence status", "stop reason", "next action", "Metrics event candidate"]) {
      if (!contract.toLowerCase().includes(phrase.toLowerCase())) {
        fail(errors, "execution envelope", `${EXECUTION_ENVELOPE_DOC_PATH} is missing canonical field guidance: ${phrase}`);
      }
    }
  }
  if (!checks.docListed) {
    fail(errors, "execution envelope", `manifest.json.docs must list ${EXECUTION_ENVELOPE_DOC_PATH}`);
  }
  if (!checks.schemaListed) {
    fail(errors, "execution envelope", "manifest.json.schemas must list schemas/execution-envelope.schema.json");
  }
  if (!checks.recordSchemaListed) {
    fail(errors, "execution envelope", "manifest.json.schemas must list schemas/execution-envelope-record.schema.json");
  }
  if (!checks.runnerResultSchemaListed) {
    fail(errors, "execution envelope", "manifest.json.schemas must list schemas/codex-runner-result.schema.json");
  }
  checks.pluginProjection = EXECUTION_ENVELOPE_PLUGIN_PROJECTION.map(({ canonical, packaged }) => {
    const canonicalPath = resolve(root, canonical);
    const packagedPath = resolve(root, packaged);
    const canonicalPresent = existsSync(canonicalPath);
    const packagedPresent = existsSync(packagedPath);
    const matches = canonicalPresent && packagedPresent && (canonical.endsWith(".json")
      ? JSON.stringify(JSON.parse(readFileSync(canonicalPath, "utf8"))) === JSON.stringify(JSON.parse(readFileSync(packagedPath, "utf8")))
      : readFileSync(canonicalPath, "utf8") === readFileSync(packagedPath, "utf8"));
    const check = { canonical, packaged, canonicalPresent, packagedPresent, matches, ok: matches };
    if (!canonicalPresent || !packagedPresent || !matches) {
      fail(errors, "execution envelope", `Claude plugin projection must match ${canonical}: ${packaged}`);
    }
    return check;
  });
  const sessionStatePath = resolve(root, EXECUTION_ENVELOPE_SESSION_STATE_PATH);
  if (!existsSync(sessionStatePath)) {
    fail(errors, "execution envelope", `session-state contract is missing: ${EXECUTION_ENVELOPE_SESSION_STATE_PATH}`);
  } else {
    const sessionState = readFileSync(sessionStatePath, "utf8");
    const legacyControlFields = ["selected_mode", "selected_skill", "last_verified_evidence", "not_verified", "blocked_reason", "required_human_approval", "resume_instruction", "stop_conditions"];
    const staleFields = legacyControlFields.filter((field) => new RegExp(`\\"${field}\\"\\s*:`).test(sessionState));
    checks.sessionState = sessionState.includes("execution_envelope") && staleFields.length === 0;
    if (!sessionState.includes("execution_envelope")) fail(errors, "execution envelope", `${EXECUTION_ENVELOPE_SESSION_STATE_PATH} must include execution_envelope`);
    if (staleFields.length > 0) fail(errors, "execution envelope", `${EXECUTION_ENVELOPE_SESSION_STATE_PATH} retains duplicate control fields: ${staleFields.join(", ")}`);
  }
  const schemaPath = resolve(root, "schemas/execution-envelope.schema.json");
  if (existsSync(schemaPath)) {
    try {
      const schema = JSON.parse(readFileSync(schemaPath, "utf8"));
      const internalProperties = schema.properties?.route?.properties?.internal?.properties ?? {};
      if (Object.hasOwn(internalProperties, "stop_if")) {
        fail(errors, "execution envelope", "schemas/execution-envelope.schema.json must keep stop_if under stop_reason only");
      }
      if (schema.properties?.metrics_event_candidate?.$ref !== "metrics-event.schema.json") {
        fail(errors, "execution envelope", "schemas/execution-envelope.schema.json.metrics_event_candidate must $ref metrics-event.schema.json");
      }
    } catch {
      // The required-schema validation reports malformed JSON separately.
    }
  }
  const recordSchemaPath = resolve(root, "schemas/execution-envelope-record.schema.json");
  if (existsSync(recordSchemaPath)) {
    try {
      const recordSchema = JSON.parse(readFileSync(recordSchemaPath, "utf8"));
      const required = new Set(recordSchema.required ?? []);
      const requiredRecordFields = ["schema_version", "record_id", "emission_class", "authority", "binding", "envelope", "envelope_sha256", "response_sha256", "control_input_sha256"];
      if (recordSchema.additionalProperties !== false || requiredRecordFields.some((field) => !required.has(field))) {
        fail(errors, "execution envelope", "schemas/execution-envelope-record.schema.json must remain a closed runner record with all binding and digest fields required");
      }
      if (recordSchema.properties?.envelope?.$ref !== "execution-envelope.schema.json") {
        fail(errors, "execution envelope", "schemas/execution-envelope-record.schema.json.envelope must $ref execution-envelope.schema.json");
      }
      if (JSON.stringify(recordSchema.properties?.emission_class?.enum) !== JSON.stringify(["sidecar", "inline_required", "diagnostic"])) {
        fail(errors, "execution envelope", "schemas/execution-envelope-record.schema.json must keep the closed sidecar, inline_required, and diagnostic emission classes");
      }
      if (recordSchema.properties?.authority?.properties?.owner?.const !== "runner") {
        fail(errors, "execution envelope", "schemas/execution-envelope-record.schema.json must keep the runner as authority owner");
      }
    } catch {
      // The required-schema validation reports malformed JSON separately.
    }
  }
  const runnerResultSchemaPath = resolve(root, "schemas/codex-runner-result.schema.json");
  if (existsSync(runnerResultSchemaPath)) {
    try {
      const runnerResultSchema = JSON.parse(readFileSync(runnerResultSchemaPath, "utf8"));
      const required = new Set(runnerResultSchema.required ?? []);
      const control = runnerResultSchema.properties?.control;
      const controlRequired = new Set(control?.required ?? []);
      if (
        runnerResultSchema.additionalProperties !== false ||
        !required.has("response_markdown") ||
        !required.has("control") ||
        Object.hasOwn(runnerResultSchema.properties ?? {}, "route") ||
        control?.additionalProperties !== false ||
        ["evidence_status", "stop_reason", "next_action"].some((field) => !controlRequired.has(field))
      ) {
        fail(errors, "execution envelope", "schemas/codex-runner-result.schema.json must remain closed, route-free, and limited to response_markdown plus dynamic control");
      }
    } catch {
      // The required-schema validation reports malformed JSON separately.
    }
  }

  for (const path of EXECUTION_ENVELOPE_SKILL_PATHS) {
    const absolutePath = resolve(root, path);
    const exists = existsSync(absolutePath);
    const text = exists ? readFileSync(absolutePath, "utf8") : "";
    const referencesContract = text.includes(EXECUTION_ENVELOPE_DOC_PATH);
    const duplicatedFields = DUPLICATED_EXECUTION_ENVELOPE_FIELDS.filter((field) => text.includes(field));
    const requiresRoutingDecision = ROUTING_DECISION_SKILL_PATHS.includes(path);
    const routingDecisionFields = ["Decisive signals:", "Reason for primary route:", "Reason for each secondary route:", "Intentionally skipped:", "Risk overlay:", "Uncertainty:"];
    const missingRoutingDecisionFields = requiresRoutingDecision ? routingDecisionFields.filter((field) => !text.includes(field)) : [];
    const ok = exists && referencesContract && duplicatedFields.length === 0 && missingRoutingDecisionFields.length === 0;
    checks.skills.push({ path, exists, referencesContract, duplicatedFields, missingRoutingDecisionFields, ok });
    if (!exists) {
      fail(errors, "execution envelope", `canonical skill is missing: ${path}`);
    } else if (!referencesContract) {
      fail(errors, "execution envelope", `${path} must reference ${EXECUTION_ENVELOPE_DOC_PATH}`);
    }
    if (duplicatedFields.length > 0) {
      fail(errors, "execution envelope", `${path} duplicates envelope fields: ${duplicatedFields.join(", ")}`);
    }
    if (missingRoutingDecisionFields.length > 0) {
      fail(errors, "execution envelope", `${path} is missing Routing Decision fields: ${missingRoutingDecisionFields.join(", ")}`);
    }
  }

  for (const path of EXECUTION_ENVELOPE_ADAPTER_PATHS) {
    const absolutePath = resolve(root, path);
    const exists = existsSync(absolutePath);
    const text = exists ? readFileSync(absolutePath, "utf8") : "";
    const expectedContractReference = path.startsWith("adapters/claude-code/plugin/")
      ? "${CLAUDE_PLUGIN_ROOT}/contracts/execution-envelope-contract.md"
      : EXECUTION_ENVELOPE_DOC_PATH;
    const promptName = path.startsWith("adapters/codex/prompts/") ? path.split("/").at(-1) : null;
    const referencesContract = text.includes(expectedContractReference)
      || (promptName ? codexCompactProfileCanonicalPaths(promptName).includes(expectedContractReference) : false);
    const hasEnvelope = text.includes("Execution Envelope:") || text.includes("Execution Envelope");
    const hasStructuredEnvelope = text.includes("fenced JSON") || /Execution Envelope:\s*```json/.test(text);
    const managedCodexBoundary = Boolean(promptName) && text.includes("{{ASK_COMPACT_CONTROLS}}") && !/Execution Envelope:\s*```json/.test(text);
    const ok = exists && referencesContract && (promptName ? managedCodexBoundary : hasEnvelope && hasStructuredEnvelope);
    checks.adapters.push({ path, expectedContractReference, exists, referencesContract, hasEnvelope, hasStructuredEnvelope, managedCodexBoundary, ok });
    if (!exists) {
      fail(errors, "execution envelope", `adapter prompt is missing: ${path}`);
    } else if (!ok) {
      fail(errors, "execution envelope", promptName
        ? `${path} must defer managed emission to generated runner controls and must not embed an independent Envelope`
        : `${path} must reference and require one fenced JSON shared Execution Envelope`);
    }
  }

  return checks;
}

function adapterProfileHasModelField(value) {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(adapterProfileHasModelField);
  return Object.entries(value).some(([key, child]) => /(^|_)model(_|$)/i.test(key) || adapterProfileHasModelField(child));
}

function normalizedRelativeProfilePath(path, { allowDot = false } = {}) {
  if (typeof path !== "string" || path.trim() === "" || path.includes("\\") || path.includes("\0") || isAbsolute(path)) return null;
  const segments = path.split("/");
  if (segments.some((segment) => segment === "" || segment === ".." || (!allowDot && segment === "."))) return null;
  if (path === "." && allowDot) return path;
  return segments.filter((segment) => segment !== ".").join("/");
}

function profilePathHasSymlink(root, path) {
  let current = resolve(root);
  for (const segment of path.split("/")) {
    current = resolve(current, segment);
    if (!existsSync(current)) return false;
    if (lstatSync(current).isSymbolicLink()) return true;
  }
  return false;
}

function isCanonicalSourcePath(path) {
  return ["AGENTS.md", "CUSTOM_INSTRUCTIONS.md", "manifest.json"].includes(path)
    || /^skills\/[a-z0-9-]+\/SKILL\.md$/.test(path)
    || /^skills\/[a-z0-9-]+\/references\/[A-Za-z0-9._/-]+$/.test(path)
    || /^docs\/[A-Za-z0-9._/-]+-contract\.md$/.test(path)
    || /^schemas\/[A-Za-z0-9._/-]+\.(?:json|ya?ml)$/.test(path)
    || CORE_IMMUTABLE_RUNTIME_ASSETS.includes(path);
}

function isCanonicalOwnedTargetPath(path) {
  return ["AGENTS.md", "CUSTOM_INSTRUCTIONS.md", "manifest.json"].includes(path)
    || path === "skills" || path.startsWith("skills/")
    || path === "schemas" || path.startsWith("schemas/")
    || /^docs\/[A-Za-z0-9._/-]+-contract\.md$/.test(path);
}

function sha256Bytes(bytes) {
  return `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
}

function stableCanonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableCanonicalJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableCanonicalJson(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

function sha256CanonicalValue(value) {
  return sha256Bytes(Buffer.from(stableCanonicalJson(value), "utf8"));
}

export function computeAdapterProfileFingerprint(profile) {
  return sha256CanonicalValue({
    canonical_source_digest: profile?.canonical_contract?.source_digest ?? null,
    renderer_id: profile?.rendering?.renderer_id ?? null,
    renderer_version: profile?.rendering?.renderer_version ?? null,
    renderer_profile: profile?.rendering?.renderer_profile ?? null,
    plan_shaping_options: profile?.rendering?.plan_shaping_options ?? null,
    renderer_inputs_digest: sha256CanonicalValue(profile?.rendering?.renderer_inputs ?? null),
    managed_inventory_digest: sha256CanonicalValue(profile?.generated_assets?.managed_assets ?? null),
  });
}

export function computeAdapterAppliedProvenanceFingerprint(provenance) {
  return sha256CanonicalValue({
    cli_options: provenance?.cli_options ?? null,
    source_revision: provenance?.source_revision ?? null,
    previous_managed_state_digest: provenance?.previous_managed_state_digest ?? null,
    partial_file_managed_subset_digest: provenance?.partial_file_managed_subset_digest ?? null,
    target_partial_file_state_digest: provenance?.target_partial_file_state_digest ?? null,
  });
}

export function computeProfilePathSetDigest(root, paths, { canonicalOnly = false } = {}) {
  const normalized = [];
  for (const candidate of paths ?? []) {
    const path = normalizedRelativeProfilePath(candidate);
    if (!path) throw new Error(`unsafe or non-normalized path: ${String(candidate)}`);
    if (canonicalOnly && !isCanonicalSourcePath(path)) throw new Error(`path is outside canonical ASK sources: ${path}`);
    if (profilePathHasSymlink(root, path)) throw new Error(`path traverses a symlink: ${path}`);
    const absolutePath = resolve(root, path);
    if (!existsSync(absolutePath) || !statSync(absolutePath).isFile()) throw new Error(`file is missing: ${path}`);
    const rootReal = realpathSync(root);
    const fileReal = realpathSync(absolutePath);
    if (fileReal !== rootReal && !fileReal.startsWith(`${rootReal}/`)) throw new Error(`path escapes validation root: ${path}`);
    normalized.push(path);
  }
  if (normalized.length === 0 || new Set(normalized).size !== normalized.length) throw new Error("paths must be non-empty and unique");
  const sorted = [...normalized].sort();
  if (JSON.stringify(normalized) !== JSON.stringify(sorted)) throw new Error("paths must use canonical lexicographic order");
  const hash = createHash("sha256");
  for (const path of sorted) {
    const bytes = readFileSync(resolve(root, path));
    hash.update(Buffer.from(`${path}\0${bytes.length}\0`, "utf8"));
    hash.update(bytes);
    hash.update(Buffer.from("\0", "utf8"));
  }
  return `sha256:${hash.digest("hex")}`;
}

export function computeCanonicalSourceDigest(root, paths) {
  return computeProfilePathSetDigest(root, paths, { canonicalOnly: true });
}

export function inspectAdapterRuntimeEvidenceArtifact(artifact, { root = null } = {}) {
  const issues = [];
  const add = (message) => issues.push(message);
  if (!root) return ["validation root is required"];
  if (!artifact || typeof artifact !== "object" || Array.isArray(artifact)) return ["evidence artifact must be an object"];
  if (artifact.schema_version !== "1.0.0") add("evidence artifact schema_version must be 1.0.0");
  if (!Array.isArray(artifact.records) || artifact.records.length === 0) return [...issues, "evidence artifact records must be non-empty"];
  const recordIds = artifact.records.map((record) => record?.record_id);
  for (const duplicate of recordIds.filter((id, index) => id && recordIds.indexOf(id) !== index)) add(`evidence record_id must be unique: ${duplicate}`);
  for (const record of artifact.records) {
    const id = record?.record_id ?? "<missing>";
    if (typeof record?.record_id !== "string" || record.record_id.trim() === "") add("evidence record_id must be non-empty");
    if (!["profile_projection", "adapter_global"].includes(record?.scope)) add(`${id} scope is invalid`);
    if (typeof record?.adapter_id !== "string" || record.adapter_id.trim() === "") add(`${id} adapter_id must be non-empty`);
    if (!Array.isArray(record?.capability_ids) || record.capability_ids.length === 0) add(`${id} capability_ids must be non-empty`);
    const expectedLevel = ADAPTER_RUNTIME_EVIDENCE_LEVEL_BY_KIND[record?.evidence_kind];
    if (!expectedLevel || record.evidence_level !== expectedLevel) add(`${id} evidence kind/level mapping is invalid`);
    if (!["pass", "fail"].includes(record?.result)) add(`${id} result must be pass or fail`);
    try {
      const actualSubjectDigest = computeProfilePathSetDigest(root, record.observed_paths);
      if (!SHA256_DIGEST_PATTERN.test(record.subject_digest ?? "") || record.subject_digest !== actualSubjectDigest) add(`${id} subject_digest does not match observed_paths`);
    } catch (error) {
      add(`${id} observed_paths are invalid: ${error.message}`);
    }
    if (record.evidence_kind === "projection_manifest") {
      if (record.scope !== "profile_projection") add(`${id} projection_manifest must use profile_projection scope`);
      for (const field of ["profile_id", "renderer_profile", "profile_fingerprint"]) if (typeof record[field] !== "string" || record[field].trim() === "") add(`${id} projection_manifest requires ${field}`);
      if (!SHA256_DIGEST_PATTERN.test(record.profile_fingerprint ?? "")) add(`${id} profile_fingerprint is invalid`);
      if (Object.hasOwn(record, "verification")) add(`${id} projection_manifest must not contain verification`);
      continue;
    }
    const verification = record.verification;
    if (!verification || typeof verification !== "object" || Array.isArray(verification)) {
      add(`${id} ${record.evidence_kind} requires verification`);
      continue;
    }
    const verifierPath = normalizedRelativeProfilePath(verification.verifier_path);
    if (!verifierPath || profilePathHasSymlink(root, verifierPath) || !existsSync(resolve(root, verifierPath)) || !statSync(resolve(root, verifierPath)).isFile()) add(`${id} verifier_path is missing or unsafe`);
    else if (!(record.observed_paths ?? []).includes(verifierPath)) add(`${id} verifier_path must be bound by observed_paths`);
    if (!Array.isArray(verification.target_paths) || verification.target_paths.length === 0) add(`${id} verification target_paths must be non-empty`);
    else {
      for (const target of verification.target_paths) {
        const path = normalizedRelativeProfilePath(target);
        if (!path || profilePathHasSymlink(root, path) || !existsSync(resolve(root, path)) || !statSync(resolve(root, path)).isFile()) add(`${id} verification target is missing or unsafe: ${String(target)}`);
        else if (!(record.observed_paths ?? []).includes(path)) add(`${id} verification target must be bound by observed_paths: ${path}`);
      }
    }
    if (verification.expected_result !== "pass" || verification.actual_result !== "pass" || verification.exit_status !== 0 || record.result !== "pass") add(`${id} verification did not produce a passing result`);
    const verifier = ADAPTER_RUNTIME_VERIFIER_FIXTURES.get(verification.fixture_id);
    if (!verifier) add(`${id} fixture_id is not registered: ${String(verification.fixture_id)}`);
    else {
      if (verification.verifier_path !== verifier.verifierPath) add(`${id} verifier_path does not match registered fixture`);
      const result = verifier.check({ root, record, verification });
      if (result !== true) add(`${id} registered verifier failed: ${String(result)}`);
    }
  }
  return [...new Set(issues)];
}

function evidenceRecordFor(root, profile, capability, reference, add) {
  const id = capability.capability_id ?? "<missing>";
  const path = normalizedRelativeProfilePath(reference?.artifact_ref);
  if (!path) {
    add(`${id} evidence artifact_ref is unsafe or non-normalized`);
    return null;
  }
  if (profilePathHasSymlink(root, path)) {
    add(`${id} evidence artifact_ref traverses a symlink: ${path}`);
    return null;
  }
  const absolutePath = resolve(root, path);
  if (!existsSync(absolutePath) || !statSync(absolutePath).isFile()) {
    add(`${id} evidence artifact is missing: ${path}`);
    return null;
  }
  const actualArtifactDigest = sha256Bytes(readFileSync(absolutePath));
  if (!SHA256_DIGEST_PATTERN.test(reference?.artifact_digest ?? "") || reference.artifact_digest !== actualArtifactDigest) {
    add(`${id} evidence artifact_digest does not match ${path}`);
    return null;
  }
  let artifact;
  try {
    artifact = JSON.parse(readFileSync(absolutePath, "utf8"));
  } catch {
    add(`${id} evidence artifact is not valid JSON: ${path}`);
    return null;
  }
  for (const issue of inspectAdapterRuntimeEvidenceArtifact(artifact, { root })) add(`${id} evidence artifact invalid: ${issue}`);
  const record = (artifact.records ?? []).find((candidate) => candidate.record_id === reference.record_id);
  if (!record) {
    add(`${id} evidence record is missing: ${reference.record_id ?? "<missing>"}`);
    return null;
  }
  for (const field of ["evidence_kind", "evidence_level", "result"]) {
    if (record[field] !== reference[field]) add(`${id} evidence ${field} does not match record ${record.record_id}`);
  }
  if (record.adapter_id !== profile.adapter_id || !(record.capability_ids ?? []).includes(id)) {
    add(`${id} evidence record ${record.record_id} does not cover adapter/capability`);
  }
  if (record.evidence_kind === "projection_manifest" && (record.profile_id !== profile.profile_id || record.renderer_profile !== profile.rendering?.renderer_profile || record.profile_fingerprint !== profile.profile_fingerprint)) {
    add(`${id} projection evidence record ${record.record_id} does not match profile identity/fingerprint`);
  }
  if (record.result !== "pass") add(`${id} evidence record ${record.record_id} did not pass`);
  try {
    const actualSubjectDigest = computeProfilePathSetDigest(root, record.observed_paths);
    if (!SHA256_DIGEST_PATTERN.test(record.subject_digest ?? "") || record.subject_digest !== actualSubjectDigest) {
      add(`${id} evidence subject_digest does not match record ${record.record_id}`);
    }
  } catch (error) {
    add(`${id} evidence record ${record.record_id} has invalid observed_paths: ${error.message}`);
  }
  return record;
}

function expectedRendererInputClosure(profile) {
  const registry = ADAPTER_RUNTIME_RENDERER_REGISTRY[profile.adapter_id];
  return registry ? registry.resolvePlan(profile.rendering?.renderer_profile).renderer_inputs : null;
}

function inspectRendererInputGroup(root, groupName, actual, expected, add) {
  if (!Array.isArray(actual) || actual.length === 0) {
    add(`rendering.renderer_inputs.${groupName} must be non-empty`);
    return;
  }
  const actualKeys = actual.map((input) => `${input?.path}\0${input?.role}`);
  const expectedKeys = expected.map((input) => `${input.path}\0${input.role}`);
  if (new Set(actualKeys).size !== actualKeys.length) add(`rendering.renderer_inputs.${groupName} paths/roles must be unique`);
  for (const expectedKey of expectedKeys) if (!actualKeys.includes(expectedKey)) add(`rendering.renderer_inputs.${groupName} is missing ${expectedKey.replace("\0", " (")})`);
  for (const actualKey of actualKeys) if (!expectedKeys.includes(actualKey)) add(`rendering.renderer_inputs.${groupName} has unexpected input ${actualKey.replace("\0", " (")})`);
  for (const input of actual) {
    const path = normalizedRelativeProfilePath(input?.path);
    if (!path || profilePathHasSymlink(root, path)) {
      add(`renderer input path is unsafe or traverses a symlink: ${String(input?.path)}`);
      continue;
    }
    const absolutePath = resolve(root, path);
    if (!existsSync(absolutePath) || !statSync(absolutePath).isFile()) {
      add(`renderer input is missing: ${path}`);
      continue;
    }
    const actualDigest = sha256Bytes(readFileSync(absolutePath));
    if (!SHA256_DIGEST_PATTERN.test(input?.digest ?? "") || input.digest !== actualDigest) add(`renderer input digest does not match: ${path}`);
  }
}

function normalizedEventSchemaIssue(root, reference) {
  const path = normalizedRelativeProfilePath(reference);
  if (!path || profilePathHasSymlink(root, path)) return `normalized event schema ref is unsafe or traverses a symlink: ${String(reference)}`;
  const absolutePath = resolve(root, path);
  if (!existsSync(absolutePath) || !statSync(absolutePath).isFile()) return `normalized event schema ref is missing or not a regular file: ${path}`;
  const registryPath = resolve(root, NORMALIZED_EVENT_SCHEMA_REGISTRY_PATH);
  if (!existsSync(registryPath) || profilePathHasSymlink(root, NORMALIZED_EVENT_SCHEMA_REGISTRY_PATH) || !statSync(registryPath).isFile()) return "normalized event schema registry is missing or unsafe";
  let registry;
  let schema;
  try {
    registry = JSON.parse(readFileSync(registryPath, "utf8"));
    schema = JSON.parse(readFileSync(absolutePath, "utf8"));
  } catch {
    return `normalized event schema or registry is invalid JSON: ${path}`;
  }
  const entry = (registry.schemas ?? []).find((candidate) => candidate.path === path);
  if (!entry) return `normalized event schema ref is not registered: ${path}`;
  if (typeof schema.$id !== "string" || schema.$id !== entry.$id) return `normalized event schema $id does not match registry: ${path}`;
  return null;
}

export function inspectAdapterRuntimeProfile(profile, { root = null } = {}) {
  const issues = [];
  const add = (message) => issues.push(message);
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return ["profile must be an object"];
  if (!root) return ["validation root is required"];
  if (!["1.0.0", "1.1.0", "1.2.0"].includes(profile.schema_version)) add("schema_version must be 1.0.0, 1.1.0, or 1.2.0");
  for (const field of ["profile_id", "adapter_id"]) {
    if (typeof profile[field] !== "string" || profile[field].trim() === "") add(`${field} must be a non-empty string`);
  }
  if (adapterProfileHasModelField(profile)) add("profile must not contain model-dependent fields");

  const canonical = profile.canonical_contract;
  if (!canonical || typeof canonical !== "object" || Array.isArray(canonical)) {
    add("canonical_contract must be an object");
  } else {
    if (typeof canonical.revision !== "string" || canonical.revision.trim() === "") add("canonical_contract.revision must be a non-empty string");
    if (!SHA256_DIGEST_PATTERN.test(canonical.source_digest ?? "")) add("canonical_contract.source_digest must use sha256:<64 lowercase hex>");
    if (!Array.isArray(canonical.source_paths) || canonical.source_paths.length === 0) add("canonical_contract.source_paths must be non-empty");
    else {
      try {
        const actualDigest = computeCanonicalSourceDigest(root, canonical.source_paths);
        if (canonical.source_digest !== actualDigest) add("canonical_contract.source_digest does not match canonical source_paths");
      } catch (error) {
        add(`canonical_contract.source_paths are invalid: ${error.message}`);
      }
    }
  }

  if (!Array.isArray(profile.capabilities)) {
    add("capabilities must be an array");
  } else {
    const ids = profile.capabilities.map((capability) => capability?.capability_id);
    for (const capabilityId of ADAPTER_RUNTIME_CAPABILITY_IDS) {
      if (!ids.includes(capabilityId)) add(`capabilities must include ${capabilityId}`);
    }
    const duplicates = ids.filter((id, index) => id && ids.indexOf(id) !== index);
    if (duplicates.length > 0) add(`capability_id must be unique: ${[...new Set(duplicates)].join(", ")}`);
    for (const capability of profile.capabilities) {
      const id = capability?.capability_id ?? "<missing>";
      if (!ADAPTER_RUNTIME_CAPABILITY_IDS.includes(id)) add(`unknown capability_id: ${id}`);
      if (!ADAPTER_RUNTIME_SUPPORT_STATUSES.includes(capability?.support)) add(`${id}.support is invalid`);
      if (!ADAPTER_RUNTIME_EVIDENCE_LEVELS.includes(capability?.evidence_level)) add(`${id}.evidence_level is invalid`);
      if (!Array.isArray(capability?.evidence_refs)) add(`${id}.evidence_refs must be an array`);
      if (!Array.isArray(capability?.limitations)) add(`${id}.limitations must be an array`);
      if (capability?.evidence_level !== "none" && (!Array.isArray(capability?.evidence_refs) || capability.evidence_refs.length === 0)) {
        add(`${id} requires evidence_refs for ${capability?.evidence_level}`);
      }
      if (capability?.evidence_level === "none" && Array.isArray(capability?.evidence_refs) && capability.evidence_refs.length > 0) add(`${id} none evidence_level must not have evidence_refs`);
      for (const reference of Array.isArray(capability?.evidence_refs) ? capability.evidence_refs : []) {
        const expectedKind = ADAPTER_RUNTIME_EVIDENCE_KIND_BY_LEVEL[capability.evidence_level];
        if (reference?.evidence_kind !== expectedKind) add(`${id} ${capability.evidence_level} requires ${expectedKind}`);
        if (reference?.evidence_level !== capability.evidence_level) add(`${id} evidence_ref level must match capability evidence_level`);
        if (reference?.result !== "pass") add(`${id} evidence_ref result must be pass`);
        evidenceRecordFor(root, profile, capability, reference, add);
      }
      if (capability?.support === "partial" && (!Array.isArray(capability?.limitations) || capability.limitations.length === 0)) {
        add(`${id} partial support requires limitations`);
      }
      const allowedDowngrades = capability?.support === "unknown"
        ? ["unknown"]
        : capability?.support === "unsupported"
          ? ["unsupported"]
          : capability?.support === "partial"
            ? ["insufficient_evidence", "manual_step", "omit"]
            : {
                none: ["insufficient_evidence"],
                projected: ["claim_projection_only"],
                runtime_detected: ["claim_runtime_detection_only"],
                executed: ["claim_execution_only"],
                behavior_verified: ["claim_behavior_verified"],
              }[capability?.evidence_level] ?? [];
      if (!allowedDowngrades.includes(capability?.downgrade_behavior)) {
        add(`${id} downgrade_behavior ${capability?.downgrade_behavior ?? "<missing>"} is inconsistent with ${capability?.support}/${capability?.evidence_level}`);
      }
    }
  }

  const rendering = profile.rendering;
  if (!rendering || typeof rendering !== "object" || Array.isArray(rendering)) {
    add("rendering must be an object");
  } else {
    for (const field of ["renderer_id", "renderer_version", "renderer_profile", "output_root"]) {
      if (typeof rendering[field] !== "string" || rendering[field].trim() === "") add(`rendering.${field} must be a non-empty string`);
    }
    if (!Array.isArray(rendering.asset_kinds) || rendering.asset_kinds.length === 0) add("rendering.asset_kinds must be non-empty");
    if (!normalizedRelativeProfilePath(rendering.output_root, { allowDot: true })) add("rendering.output_root is unsafe or non-normalized");
    const rendererRegistration = ADAPTER_RUNTIME_RENDERER_REGISTRY[profile.adapter_id];
    let resolvedPlan = null;
    if (!rendererRegistration) add(`adapter has no renderer registration: ${profile.adapter_id}`);
    else {
      if (rendering.renderer_id !== rendererRegistration.rendererId) add(`renderer_id must match adapter registry: ${rendererRegistration.rendererId}`);
      if (rendering.renderer_version !== rendererRegistration.rendererVersion) add(`renderer_version must match adapter registry: ${rendererRegistration.rendererVersion}`);
      try {
        resolvedPlan = rendererRegistration.resolvePlan(rendering.renderer_profile);
        if (stableCanonicalJson(rendering.plan_shaping_options ?? null) !== stableCanonicalJson(resolvedPlan.plan_shaping_options)) add("plan_shaping_options must match the static profile evidence projection");
      } catch (error) {
        add(`renderer_profile cannot resolve plan-shaping options: ${error.message}`);
      }
    }
    if (["1.1.0", "1.2.0"].includes(profile.schema_version)) {
      if (!Array.isArray(rendering.compact_profiles) || rendering.compact_profiles.length === 0) add(`schema_version ${profile.schema_version} requires rendering.compact_profiles`);
      else if (stableCanonicalJson(rendering.compact_profiles) !== stableCanonicalJson(resolvedPlan?.compactProfiles ?? [])) add("rendering.compact_profiles must exactly match the shared adapter projection plan");
    } else if (Object.hasOwn(rendering, "compact_profiles")) {
      add("schema_version 1.0.0 must not contain rendering.compact_profiles");
    }
    for (const ref of ["canonical_contract.revision", "canonical_contract.source_digest", "profile_id", "rendering.plan_shaping_options", "rendering.renderer_inputs"]) {
      if (!Array.isArray(rendering.deterministic_input_refs) || !rendering.deterministic_input_refs.includes(ref)) add(`rendering.deterministic_input_refs must include ${ref}`);
    }
    let expectedInputs = null;
    try {
      expectedInputs = expectedRendererInputClosure(profile);
    } catch (error) {
      add(`renderer_profile cannot resolve input closure: ${error.message}`);
    }
    if (!expectedInputs) add(`adapter has no renderer input closure: ${profile.adapter_id}`);
    else {
      inspectRendererInputGroup(root, "canonical", rendering.renderer_inputs?.canonical, expectedInputs.canonical, add);
      inspectRendererInputGroup(root, "adapter_owned", rendering.renderer_inputs?.adapter_owned, expectedInputs.adapter_owned, add);
      const canonicalInputPaths = (rendering.renderer_inputs?.canonical ?? []).map((input) => input.path);
      if (JSON.stringify(canonical?.source_paths ?? []) !== JSON.stringify(canonicalInputPaths)) add("canonical_contract.source_paths must exactly match canonical renderer input paths");
    }
    const applyContract = rendering.lifecycle_apply_contract;
    const requiredProvenanceFields = ["cli_options", "source_revision", "previous_managed_state_digest", "partial_file_managed_subset_digest", "target_partial_file_state_digest"];
    if (!applyContract || typeof applyContract !== "object" || Array.isArray(applyContract)) add("rendering.lifecycle_apply_contract must be an object");
    else {
      if (applyContract.plan_boundary !== "pure_source_projection") add("lifecycle apply plan_boundary must be pure_source_projection");
      if (applyContract.target_state_dependent !== true) add("lifecycle apply must declare target_state_dependent");
      if (JSON.stringify([...(applyContract.applied_provenance_fields ?? [])].sort()) !== JSON.stringify([...requiredProvenanceFields].sort())) add("lifecycle apply provenance fields must exactly cover CLI options, source revision, previous managed state, and partial-file subset");
    }
  }

  const assets = profile.generated_assets;
  if (!assets || typeof assets !== "object" || Array.isArray(assets)) {
    add("generated_assets must be an object");
  } else {
    if (assets.owner !== "adapter") add("generated_assets.owner must be adapter");
    if (!Array.isArray(assets.managed_assets) || assets.managed_assets.length === 0) add("generated_assets.managed_assets must be non-empty");
    else {
      const seenPaths = new Set();
      for (const asset of assets.managed_assets) {
        const path = normalizedRelativeProfilePath(asset?.path);
        if (!path) {
          add(`managed asset path is unsafe or non-normalized: ${String(asset?.path)}`);
          continue;
        }
        if (seenPaths.has(path)) add(`managed asset path must be unique: ${path}`);
        seenPaths.add(path);
        if (profilePathHasSymlink(root, path)) add(`managed asset path traverses a symlink: ${path}`);
        if (isCanonicalOwnedTargetPath(path)) add(`managed asset path intersects canonical/core ownership: ${path}`);
        const sourceRef = normalizedRelativeProfilePath(asset?.inventory_source_ref);
        if (!sourceRef || profilePathHasSymlink(root, sourceRef) || !existsSync(resolve(root, sourceRef)) || !statSync(resolve(root, sourceRef)).isFile()) add(`managed asset inventory_source_ref is missing, unsafe, or not a regular file: ${String(asset?.inventory_source_ref)}`);
      }
      let expectedAssets = [];
      try {
        expectedAssets = ADAPTER_RUNTIME_RENDERER_REGISTRY[profile.adapter_id]?.resolvePlan(rendering?.renderer_profile)?.projectedManagedAssets ?? [];
      } catch (error) {
        add(`renderer_profile cannot resolve managed asset inventory: ${error.message}`);
      }
      const inventoryKey = (asset) => [asset.path, asset.asset_kind, asset.ownership_mode, asset.inventory_source_ref].join("\0");
      const actualKeys = assets.managed_assets.map(inventoryKey);
      const expectedKeys = expectedAssets.map(inventoryKey);
      for (const expectedKey of expectedKeys) if (!actualKeys.includes(expectedKey)) add(`managed asset inventory is missing ${expectedKey.split("\0")[0]}`);
      for (const actualKey of actualKeys) if (!expectedKeys.includes(actualKey)) add(`managed asset inventory has unexpected asset ${actualKey.split("\0")[0]}`);
      const renderedKinds = new Set(rendering?.asset_kinds ?? []);
      const inventoriedKinds = new Set(assets.managed_assets.map((asset) => asset.asset_kind));
      for (const kind of renderedKinds) if (!inventoriedKinds.has(kind)) add(`rendering asset_kind has no managed inventory: ${kind}`);
      for (const kind of inventoriedKinds) if (!renderedKinds.has(kind)) add(`managed inventory asset_kind is not rendered: ${kind}`);
    }
    for (const operation of ADAPTER_RUNTIME_LIFECYCLE_OPERATIONS) {
      if (!Array.isArray(assets.lifecycle_operations) || !assets.lifecycle_operations.includes(operation)) add(`generated_assets.lifecycle_operations must include ${operation}`);
    }
    if (!["fail", "report", "regenerate"].includes(assets.drift_policy)) add("generated_assets.drift_policy is invalid");
  }

  const privacy = profile.privacy;
  if (!privacy || typeof privacy !== "object" || Array.isArray(privacy)) {
    add("privacy must be an object");
  } else {
    if (!["disabled", "local_opt_in", "local_enabled"].includes(privacy.event_collection)) add("privacy.event_collection is invalid");
    if (!["disabled", "approval_required"].includes(privacy.external_publication)) add("privacy.external_publication must be disabled or approval_required");
    if (privacy.raw_prompt_storage !== "prohibited") add("privacy.raw_prompt_storage must be prohibited");
    if (privacy.sensitive_payload_storage !== "prohibited") add("privacy.sensitive_payload_storage must be prohibited");
  }
  if (!Array.isArray(profile.normalized_event_schema_refs)) add("normalized_event_schema_refs must be an array");
  else {
    if (privacy?.event_collection !== "disabled" && profile.normalized_event_schema_refs.length === 0) add("enabled event_collection requires a normalized event schema ref");
    for (const reference of profile.normalized_event_schema_refs) {
      const issue = normalizedEventSchemaIssue(root, reference);
      if (issue) add(issue);
    }
  }
  const actualProfileFingerprint = computeAdapterProfileFingerprint(profile);
  if (!SHA256_DIGEST_PATTERN.test(profile.profile_fingerprint ?? "") || profile.profile_fingerprint !== actualProfileFingerprint) add("profile_fingerprint does not match canonical/rendering/inventory provenance");
  return issues;
}

function validateAdapterRuntimeProfileContract(root, manifest, errors) {
  const active = manifest?.name === "agent-spectrum-kernel";
  const checks = { active, contractPresent: false, schemaPresent: false, evidenceSchemaPresent: false, eventSchemaRegistryPresent: false, fixturePresent: false, evidenceFixturePresent: false, requiredAdaptersPresent: false, profiles: [] };
  if (!active) return checks;
  checks.contractPresent = existsSync(resolve(root, ADAPTER_RUNTIME_BOUNDARY_CONTRACT_PATH));
  checks.schemaPresent = existsSync(resolve(root, ADAPTER_RUNTIME_PROFILE_SCHEMA_PATH));
  checks.evidenceSchemaPresent = existsSync(resolve(root, ADAPTER_RUNTIME_EVIDENCE_SCHEMA_PATH));
  checks.eventSchemaRegistryPresent = existsSync(resolve(root, NORMALIZED_EVENT_SCHEMA_REGISTRY_PATH));
  checks.fixturePresent = existsSync(resolve(root, ADAPTER_RUNTIME_PROFILE_FIXTURE_PATH));
  checks.evidenceFixturePresent = existsSync(resolve(root, ADAPTER_RUNTIME_EVIDENCE_FIXTURE_PATH));
  if (!checks.contractPresent) fail(errors, "adapter runtime profile", `contract is missing: ${ADAPTER_RUNTIME_BOUNDARY_CONTRACT_PATH}`);
  if (!checks.schemaPresent) fail(errors, "adapter runtime profile", `schema is missing: ${ADAPTER_RUNTIME_PROFILE_SCHEMA_PATH}`);
  if (!checks.evidenceSchemaPresent) fail(errors, "adapter runtime profile", `schema is missing: ${ADAPTER_RUNTIME_EVIDENCE_SCHEMA_PATH}`);
  if (!checks.eventSchemaRegistryPresent) fail(errors, "adapter runtime profile", `registry is missing: ${NORMALIZED_EVENT_SCHEMA_REGISTRY_PATH}`);
  if (!checks.fixturePresent) fail(errors, "adapter runtime profile", `fixture is missing: ${ADAPTER_RUNTIME_PROFILE_FIXTURE_PATH}`);
  if (!checks.evidenceFixturePresent) fail(errors, "adapter runtime profile", `evidence fixture is missing: ${ADAPTER_RUNTIME_EVIDENCE_FIXTURE_PATH}`);
  if (!manifest.docs?.includes(ADAPTER_RUNTIME_BOUNDARY_CONTRACT_PATH) || !manifest.docs?.includes(ADAPTER_RUNTIME_PROFILE_FIXTURE_PATH) || !manifest.docs?.includes(ADAPTER_RUNTIME_EVIDENCE_FIXTURE_PATH)) {
    fail(errors, "adapter runtime profile", "manifest.json.docs must list the adapter runtime contract, profile fixture, and evidence fixture");
  }
  if (!manifest.schemas?.includes(ADAPTER_RUNTIME_PROFILE_SCHEMA_PATH)) {
    fail(errors, "adapter runtime profile", `manifest.json.schemas must list ${ADAPTER_RUNTIME_PROFILE_SCHEMA_PATH}`);
  }
  if (!manifest.schemas?.includes(ADAPTER_RUNTIME_EVIDENCE_SCHEMA_PATH) || !manifest.schemas?.includes(NORMALIZED_EVENT_SCHEMA_REGISTRY_PATH)) {
    fail(errors, "adapter runtime profile", "manifest.json.schemas must list the evidence schema and normalized event schema registry");
  }
  if (checks.contractPresent) {
    const contract = readFileSync(resolve(root, ADAPTER_RUNTIME_BOUNDARY_CONTRACT_PATH), "utf8");
    for (const phrase of ["Canonical ASK owns", "Adapter runtime owns", "Required downgrade", "Deterministic rendering contract", "model name"]) {
      if (!contract.includes(phrase)) fail(errors, "adapter runtime profile", `${ADAPTER_RUNTIME_BOUNDARY_CONTRACT_PATH} is missing ${phrase}`);
    }
  }
  if (checks.schemaPresent) {
    try {
      const schema = JSON.parse(readFileSync(resolve(root, ADAPTER_RUNTIME_PROFILE_SCHEMA_PATH), "utf8"));
      const capabilityProperties = schema.properties?.capabilities?.items?.properties ?? {};
      for (const id of ADAPTER_RUNTIME_CAPABILITY_IDS) {
        if (!capabilityProperties.capability_id?.enum?.includes(id)) fail(errors, "adapter runtime profile", `schema capability enum is missing ${id}`);
      }
      for (const status of ADAPTER_RUNTIME_SUPPORT_STATUSES) {
        if (!capabilityProperties.support?.enum?.includes(status)) fail(errors, "adapter runtime profile", `schema support enum is missing ${status}`);
      }
      for (const level of ADAPTER_RUNTIME_EVIDENCE_LEVELS) {
        if (!capabilityProperties.evidence_level?.enum?.includes(level)) fail(errors, "adapter runtime profile", `schema evidence enum is missing ${level}`);
      }
    } catch {
      // Required-schema validation reports malformed JSON separately.
    }
  }
  if (checks.fixturePresent) {
    try {
      const fixture = JSON.parse(readFileSync(resolve(root, ADAPTER_RUNTIME_PROFILE_FIXTURE_PATH), "utf8"));
      for (const profile of fixture.profiles ?? []) {
        const issues = inspectAdapterRuntimeProfile(profile, { root });
        checks.profiles.push({ profileId: profile.profile_id, issues, ok: issues.length === 0 });
        for (const issue of issues) fail(errors, "adapter runtime profile", `${profile.profile_id ?? "<missing>"}: ${issue}`);
      }
      checks.requiredAdaptersPresent = ["claude_code", "codex"].every((adapterId) => (fixture.profiles ?? []).some((profile) => profile.adapter_id === adapterId));
      for (const adapterId of ["claude_code", "codex"]) {
        if (!(fixture.profiles ?? []).some((profile) => profile.adapter_id === adapterId)) fail(errors, "adapter runtime profile", `fixture must include ${adapterId}`);
      }
    } catch (error) {
      fail(errors, "adapter runtime profile", `fixture is invalid JSON: ${error.message}`);
    }
  }
  if (checks.evidenceFixturePresent) {
    try {
      const artifact = JSON.parse(readFileSync(resolve(root, ADAPTER_RUNTIME_EVIDENCE_FIXTURE_PATH), "utf8"));
      for (const issue of inspectAdapterRuntimeEvidenceArtifact(artifact, { root })) fail(errors, "adapter runtime evidence", issue);
    } catch (error) {
      fail(errors, "adapter runtime evidence", `fixture is invalid JSON: ${error.message}`);
    }
  }
  return checks;
}

function lifecycleValuesEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export function traceabilityScenarioMatchesExpectation(scenario, issues) {
  if (scenario.expected === "valid") return issues.length === 0;
  const expectedErrors = Array.isArray(scenario.expected_errors) ? scenario.expected_errors : [];
  return scenario.expected === "invalid"
    && expectedErrors.length > 0
    && issues.length > 0
    && lifecycleValuesEqual(issues, expectedErrors);
}

export function traceabilityRequiredOutcomeIssue(scenario) {
  const requiredExpected = REQUIRED_TRACEABILITY_SCENARIOS.get(scenario.id);
  return requiredExpected && scenario.expected !== requiredExpected
    ? `required scenario ${scenario.id} must remain ${requiredExpected}, got ${scenario.expected}`
    : null;
}

function checkLifecycleIdentity(issues, owner, artifactId, type, itemId) {
  try {
    validateId(artifactId, type);
    if (itemId !== undefined) validateItem(itemId);
    return true;
  } catch (error) {
    issues.push(`${owner} violates semantic-id/1: ${error.message}`);
    return false;
  }
}

function checkLocalReference(issues, owner, ref) {
  if (Object.keys(ref).some(key => !["artifact_id", "item_id", "observed_revision"].includes(key))) {
    issues.push(`${owner} has unsupported fields in a local reference`);
    return false;
  }
  return checkLifecycleIdentity(issues, owner, ref.artifact_id, undefined, ref.item_id);
}

export function inspectLifecycleScenario(scenario) {
  const issues = inspectLifecycleStructure(scenario);
  for (const artifact of Array.isArray(scenario.artifacts) ? scenario.artifacts : []) {
    if (!artifact?.id) continue;
    checkLifecycleIdentity(issues, artifact.id, artifact.id, artifact.type);
    for (const ref of Array.isArray(artifact.upstream_refs) ? artifact.upstream_refs : []) {
      if (ref?.artifact_id) checkLocalReference(issues, `${artifact.id} upstream_refs`, ref);
    }
  }
  return issues;
}

function inspectLifecycleStructure(scenario) {
  const issues = [];
  const artifacts = Array.isArray(scenario.artifacts) ? scenario.artifacts : [];
  const seen = new Map();
  for (const artifact of artifacts) {
    if (!artifact || typeof artifact !== "object") {
      issues.push("artifact must be an object");
      continue;
    }
    if (typeof artifact.id !== "string" || artifact.id.length === 0) issues.push("artifact is missing id");
    if (!LIFECYCLE_ARTIFACT_TYPES.includes(artifact.type)) {
      issues.push(`${artifact.id ?? "artifact"} has unknown type ${artifact.type}`);
      continue;
    }
    if (seen.has(artifact.id)) issues.push(`duplicate artifact id ${artifact.id}`);
    const refs = Array.isArray(artifact.upstream_refs) ? artifact.upstream_refs : [];
    const traceEnabled = Object.hasOwn(artifact, "revision");
    if (traceEnabled && (!Number.isInteger(artifact.revision) || artifact.revision < 1)) {
      issues.push(`${artifact.id} trace-enabled artifact requires a positive revision`);
    }
    const refIds = refs.map((ref) => {
      if (traceEnabled) {
        if (!ref || typeof ref !== "object" || Array.isArray(ref) || typeof ref.artifact_id !== "string" || !ref.artifact_id || !Number.isInteger(ref.observed_revision) || ref.observed_revision < 1) {
          issues.push(`${artifact.id} trace-enabled upstream ref requires artifact_id and positive observed_revision`);
          return null;
        }
        return ref.artifact_id;
      }
      if (typeof ref !== "string" || !ref) {
        issues.push(`${artifact.id} unversioned upstream refs must be artifact ID strings`);
        return null;
      }
      return ref;
    });
    for (const [index, refId] of refIds.entries()) {
      if (!refId) continue;
      if (!seen.has(refId)) issues.push(`${artifact.id} references missing or downstream artifact ${refId}`);
      else if (traceEnabled) {
        const upstream = seen.get(refId);
        if (!Number.isInteger(upstream.revision) || upstream.revision !== refs[index].observed_revision) {
          issues.push(`${artifact.id} upstream ref ${refId} is stale or targets an unversioned artifact`);
        }
      }
    }

    const fieldSource = artifact.type === "compact" ? artifact.boundaries : artifact.fields;
    const fields = fieldSource && typeof fieldSource === "object" && !Array.isArray(fieldSource) ? fieldSource : {};
    if (artifact.type === "compact") {
      if (!Array.isArray(artifact.upstream_refs)) issues.push(`${artifact.id} compact artifact requires upstream_refs`);
      if (!Array.isArray(artifact.deltas)) issues.push(`${artifact.id} compact artifact requires deltas`);
    }
    const missing = LIFECYCLE_REQUIRED_FIELDS[artifact.type].filter((field) => !Object.hasOwn(fields, field));
    if (missing.length > 0) issues.push(`${artifact.id} is missing required ${artifact.type} fields: ${missing.join(", ")}`);

    const inheritedByField = new Map();
    for (const ref of refIds) {
      if (!ref) continue;
      const upstream = seen.get(ref);
      if (!upstream) continue;
      for (const [field, value] of Object.entries(upstream.effectiveFields)) {
        const values = inheritedByField.get(field) ?? [];
        values.push({ ref, value });
        inheritedByField.set(field, values);
      }
    }
    const effectiveFields = {};
    const conflictingFields = new Map();
    for (const [field, values] of inheritedByField) {
      const distinct = [];
      for (const entry of values) {
        if (!distinct.some((candidate) => lifecycleValuesEqual(candidate.value, entry.value))) distinct.push(entry);
      }
      if (distinct.length === 1) effectiveFields[field] = distinct[0].value;
      else conflictingFields.set(field, values);
    }

    const deltas = Array.isArray(artifact.deltas) ? artifact.deltas : [];
    for (const [field, values] of conflictingFields) {
      const conflictRefs = [...new Set(values.map(({ ref }) => ref))].sort();
      const resolvingDelta = deltas.find((delta) => {
        const supersedes = Array.isArray(delta.supersedes_refs) ? [...new Set(delta.supersedes_refs)].sort() : [];
        return delta.field === field && conflictRefs.every((ref) => supersedes.includes(ref));
      });
      if (!resolvingDelta) issues.push(`conflicting upstream field ${field} requires an explicit superseding delta for ${conflictRefs.join(", ")}`);
    }

    for (const [field, value] of Object.entries(fields)) {
      if (!LIFECYCLE_FIELD_OWNERS[artifact.type].includes(field)) {
        issues.push(`${artifact.type} cannot own ${field}`);
      }
      for (const ref of refIds) {
        if (!ref) continue;
        const upstream = seen.get(ref);
        if (upstream && Object.hasOwn(upstream.effectiveFields, field) && !lifecycleValuesEqual(upstream.effectiveFields[field], value)) {
          const hasDelta = deltas.some((delta) => delta.target_ref === ref && delta.field === field && lifecycleValuesEqual(delta.to, value));
          if (!hasDelta) issues.push(`changed upstream field ${field} requires an explicit delta`);
        }
      }
    }

    for (const delta of deltas) {
      const upstream = seen.get(delta.target_ref);
      if (!upstream || !refIds.includes(delta.target_ref)) {
        issues.push(`${artifact.id} delta target ${delta.target_ref} is not an upstream ref`);
        continue;
      }
      if (!Object.hasOwn(upstream.effectiveFields, delta.field)) issues.push(`${artifact.id} delta field ${delta.field} is absent from effective ${delta.target_ref}`);
      if (!lifecycleValuesEqual(upstream.effectiveFields[delta.field], delta.from)) issues.push(`${artifact.id} delta from value does not match effective ${delta.target_ref}.${delta.field}`);
      for (const field of ["to", "reason", "decision_evidence"]) {
        if (!Object.hasOwn(delta, field) || delta[field] === "") issues.push(`${artifact.id} delta ${delta.field} is missing ${field}`);
      }
      if (Array.isArray(delta.supersedes_refs)) {
        for (const ref of delta.supersedes_refs) {
          if (!refIds.includes(ref)) issues.push(`${artifact.id} delta supersedes non-upstream ref ${ref}`);
        }
      }
      if (LIFECYCLE_FIELD_OWNERS.requirement.includes(delta.field) && !/^Human-confirmed:|^Authoritative:/.test(delta.decision_evidence ?? "")) {
        issues.push(`${artifact.id} changes Requirement-owned ${delta.field} without authoritative decision evidence`);
      }
      effectiveFields[delta.field] = delta.to;
    }
    for (const [field, value] of Object.entries(fields)) effectiveFields[field] = value;
    seen.set(artifact.id, { ...artifact, fields, effectiveFields });
  }
  return issues;
}

function validateLifecycleArtifactContract(root, manifest, errors) {
  const active = manifest?.name === "agent-spectrum-kernel";
  const checks = { active, contractPresent: false, fixturePresent: false, skills: [], adapters: [], scenarios: [], planProjections: [] };
  if (!active) return checks;

  checks.contractPresent = existsSync(resolve(root, LIFECYCLE_ARTIFACT_CONTRACT_PATH));
  checks.fixturePresent = existsSync(resolve(root, LIFECYCLE_ARTIFACT_FIXTURE_PATH));
  if (!checks.contractPresent) fail(errors, "lifecycle artifact contract", `canonical contract is missing: ${LIFECYCLE_ARTIFACT_CONTRACT_PATH}`);
  if (!checks.fixturePresent) fail(errors, "lifecycle artifact contract", `fixture is missing: ${LIFECYCLE_ARTIFACT_FIXTURE_PATH}`);
  if (!manifest?.docs?.includes(LIFECYCLE_ARTIFACT_CONTRACT_PATH) || !manifest?.docs?.includes(LIFECYCLE_ARTIFACT_FIXTURE_PATH)) {
    fail(errors, "lifecycle artifact contract", "manifest.json.docs must list the canonical contract and lifecycle fixture");
  }
  if (!checks.contractPresent || !checks.fixturePresent) return checks;

  const contract = readFileSync(resolve(root, LIFECYCLE_ARTIFACT_CONTRACT_PATH), "utf8");
  for (const phrase of ["reference plus delta", "Requirement Contract", "Spec", "Work Package", "Verification Contract", "Implementation Contract", "Required fields", "Conditional fields", "Compact artifact", "effective field map", "supersedes_refs", "Contradictory"]) {
    if (!contract.toLowerCase().includes(phrase.toLowerCase())) fail(errors, "lifecycle artifact contract", `${LIFECYCLE_ARTIFACT_CONTRACT_PATH} is missing ${phrase}`);
  }
  for (const path of LIFECYCLE_ARTIFACT_SKILL_PATHS) {
    const text = existsSync(resolve(root, path)) ? readFileSync(resolve(root, path), "utf8") : "";
    const referencesContract = text.includes(LIFECYCLE_ARTIFACT_CONTRACT_PATH);
    const forbiddenDuplicateSections = path === "skills/test-first-verification/SKILL.md" ? ["Not verified:", "Next verification:"] : [];
    const duplicates = forbiddenDuplicateSections.filter((section) => new RegExp(`^${section.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "m").test(text));
    const ok = referencesContract && duplicates.length === 0;
    checks.skills.push({ path, referencesContract, duplicates, ok });
    if (!referencesContract) fail(errors, "lifecycle artifact contract", `${path} must reference ${LIFECYCLE_ARTIFACT_CONTRACT_PATH}`);
    if (duplicates.length > 0) fail(errors, "lifecycle artifact contract", `${path} duplicates verification evidence or next-action sections: ${duplicates.join(", ")}`);
  }
  for (const path of LIFECYCLE_ARTIFACT_ADAPTER_PATHS) {
    const text = existsSync(resolve(root, path)) ? readFileSync(resolve(root, path), "utf8") : "";
    const promptName = path.startsWith("adapters/codex/prompts/") ? path.split("/").at(-1) : null;
    const compactSources = promptName ? codexCompactProfileCanonicalPaths(promptName) : [];
    const referencesContract = text.includes(LIFECYCLE_ARTIFACT_CONTRACT_PATH) || compactSources.includes(LIFECYCLE_ARTIFACT_CONTRACT_PATH);
    const forbiddenDuplicateSections = path === "adapters/codex/prompts/skill-implement.md"
      ? ["Changed:", "Verified:", "Not verified:", "Risks / assumptions:", "Next:"]
      : path === "adapters/codex/prompts/skill-verify.md"
        ? ["Not verified:", "Next verification:"]
        : [];
    const requiredHeaderPhrases = path.endsWith("skill-implement.md")
      ? ["Artifact ID", "Artifact type: implementation", "Upstream refs"]
      : path.endsWith("skill-verify.md")
        ? ["Artifact ID", "Artifact type: verification", "Upstream refs"]
        : [];
    const duplicates = forbiddenDuplicateSections.filter((section) => new RegExp(`^${section.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "m").test(text));
    const missingHeaders = requiredHeaderPhrases.filter((phrase) => !text.includes(phrase));
    const ok = referencesContract && duplicates.length === 0 && missingHeaders.length === 0;
    checks.adapters.push({ path, referencesContract, duplicates, missingHeaders, ok });
    if (!referencesContract) fail(errors, "lifecycle artifact contract", `${path} must reference ${LIFECYCLE_ARTIFACT_CONTRACT_PATH}`);
    if (duplicates.length > 0) fail(errors, "lifecycle artifact contract", `${path} duplicates lifecycle or next-action output sections: ${duplicates.join(", ")}`);
    if (missingHeaders.length > 0) fail(errors, "lifecycle artifact contract", `${path} is missing canonical artifact header fields: ${missingHeaders.join(", ")}`);
  }

  let fixture;
  try {
    fixture = JSON.parse(readFileSync(resolve(root, LIFECYCLE_ARTIFACT_FIXTURE_PATH), "utf8"));
  } catch (error) {
    fail(errors, "lifecycle artifact contract", `${LIFECYCLE_ARTIFACT_FIXTURE_PATH} is not valid JSON: ${error.message}`);
    return checks;
  }
  const requiredScenarios = new Set(["complete", "partial", "compact", "changed-assumption", "contradictory", "conflicting-upstreams", "consecutive-deltas", "superseding-upstreams", "work-package-plan-projection"]);
  for (const scenario of fixture.scenarios ?? []) {
    requiredScenarios.delete(scenario.id);
    const issues = inspectLifecycleScenario(scenario);
    const expectedErrors = Array.isArray(scenario.expected_errors) ? scenario.expected_errors : [];
    const ok = scenario.expected === "valid"
      ? issues.length === 0
      : scenario.expected === "invalid" && issues.length > 0 && expectedErrors.every((expected) => issues.includes(expected));
    checks.scenarios.push({ id: scenario.id, expected: scenario.expected, issues, ok });
    if (!ok) fail(errors, "lifecycle artifact contract", `scenario ${scenario.id} did not match expectation: ${issues.join("; ") || "no issues"}`);
  }
  if (requiredScenarios.size > 0) fail(errors, "lifecycle artifact contract", `missing scenarios: ${[...requiredScenarios].join(", ")}`);

  const projectionScenario = fixture.scenarios?.find((scenario) => scenario.id === "work-package-plan-projection");
  const fixtureProjection = projectionScenario?.artifacts?.find((artifact) => artifact.type === "work_package");
  const fixtureFieldNames = Object.keys(fixtureProjection?.fields ?? {}).sort();
  const fixtureHeaderNames = Object.keys(fixtureProjection ?? {}).filter((key) => key !== "fields").sort();
  try {
    const plan = JSON.parse(readFileSync(resolve(root, WORK_PACKAGE_PLAN_FIXTURE_PATH), "utf8"));
    for (const workPackage of plan.packages ?? []) {
      const projection = projectWorkPackagePlanEntryToLifecycleArtifact(workPackage);
      const independentlyMaterialized = {
        id: workPackage.artifact_id,
        type: workPackage.artifact_type,
        revision: workPackage.revision,
        upstream_refs: structuredClone(workPackage.upstream_refs),
        fields: {
          allowed_scope: structuredClone(workPackage.allowed_scope),
          forbidden_scope: structuredClone(workPackage.forbidden_scope),
          ordered_tasks: structuredClone(workPackage.ordered_tasks),
          dependencies: structuredClone(workPackage.dependencies),
          stop_conditions: structuredClone(workPackage.stop_conditions),
          evidence_expectations: structuredClone(workPackage.expected_evidence_ids),
        },
      };
      const typedIssues = validateWorkPackageLifecycleProjection(workPackage, independentlyMaterialized);
      const upstreamStubs = projection.upstream_refs.map((reference) => ({
        id: reference.artifact_id,
        type: "spec",
        revision: reference.observed_revision,
        upstream_refs: [],
        fields: {
          behavior_delta: "External trace-enabled authority placeholder for projection validation.",
          acceptance_criteria: ["The projected Work Package observes this exact artifact revision."],
        },
      }));
      // This projection checks field ownership and revision binding for a
      // fixed, externally identified plan. Its original IDs are part of the plan.
      const lifecycleIssues = inspectLifecycleStructure({
        artifacts: [...upstreamStubs, independentlyMaterialized],
      });
      const fieldNames = Object.keys(projection.fields ?? {}).sort();
      const headerNames = Object.keys(projection).filter((key) => key !== "fields").sort();
      if (!lifecycleValuesEqual(fieldNames, fixtureFieldNames)) {
        lifecycleIssues.push(`projection fields differ from fixture contract: ${fieldNames.join(", ")}`);
      }
      if (!lifecycleValuesEqual(headerNames, fixtureHeaderNames)) {
        lifecycleIssues.push(`projection headers differ from fixture contract: ${headerNames.join(", ")}`);
      }
      const ok = typedIssues.length === 0 && lifecycleIssues.length === 0;
      checks.planProjections.push({ packageId: workPackage.package_id, artifactId: projection.id, revision: projection.revision, upstreamRefs: projection.upstream_refs, headerNames, fieldNames, typedIssues, lifecycleIssues, ok });
      if (!ok) {
        fail(errors, "lifecycle artifact contract", `plan package ${workPackage.package_id} projection is invalid: ${[
          ...typedIssues.map((entry) => `${entry.code} ${entry.path}: ${entry.message}`),
          ...lifecycleIssues,
        ].join("; ")}`);
      }
    }
  } catch (error) {
    fail(errors, "lifecycle artifact contract", `${WORK_PACKAGE_PLAN_FIXTURE_PATH} projection validation failed: ${error.message}`);
  }
  return checks;
}

function traceRefLabel(ref) {
  if (!ref || typeof ref !== "object") return "invalid-ref";
  const revision = Number.isInteger(ref.observed_revision) ? `@${ref.observed_revision}` : "";
  return `${ref.artifact_id ?? "missing-artifact"}${revision}${ref.item_id ? `#${ref.item_id}` : ""}`;
}

export function inspectTraceabilityScenarioResult(scenario) {
  const issues = [];
  const gaps = [];
  const artifacts = Array.isArray(scenario.artifacts) ? scenario.artifacts : [];
  const claims = Array.isArray(scenario.claims) ? scenario.claims : [];
  const exemption = scenario.exemption;
  if (exemption !== undefined) {
    if (exemption?.kind !== "trivial_localized" || typeof exemption.reason !== "string" || !exemption.reason || typeof exemption.source_ref !== "string" || !exemption.source_ref) {
      issues.push("traceability exemption requires kind trivial_localized, reason, and source_ref");
    }
    const observedFacts = Array.isArray(exemption?.observed_facts) ? exemption.observed_facts : [];
    const observedSignals = new Set(observedFacts.filter((fact) => fact && typeof fact.evidence === "string" && fact.evidence).map((fact) => fact.signal));
    const missingFacts = TRACEABILITY_EXEMPTION_FACTS.filter((signal) => !observedSignals.has(signal));
    if (missingFacts.length > 0) issues.push(`traceability exemption requires observed facts: ${missingFacts.join(", ")}`);
    if (artifacts.length > 0) issues.push("traceability exemption cannot be combined with lifecycle trace artifacts");
    if (claims.length > 0) issues.push("traceability exemption cannot be combined with completion, merge, or release claims");
    const requiredGates = Array.isArray(scenario.required_gates) ? scenario.required_gates : [];
    if (requiredGates.length > 0) issues.push(`traceability exemption cannot bypass required gates: ${requiredGates.join(", ")}`);
  }

  const artifactById = new Map();
  for (const artifact of artifacts) {
    if (!artifact || typeof artifact !== "object") {
      issues.push("traceability artifact must be an object");
      continue;
    }
    if (typeof artifact.id !== "string" || !artifact.id) {
      issues.push("traceability artifact is missing id");
      continue;
    }
    if (artifactById.has(artifact.id)) issues.push(`duplicate traceability artifact id ${artifact.id}`);
    checkLifecycleIdentity(issues, artifact.id, artifact.id, artifact.type);
    if (!Object.hasOwn(TRACEABILITY_ARTIFACT_ITEM_KINDS, artifact.type)) issues.push(`${artifact.id} has unknown traceability type ${artifact.type}`);
    if (!Number.isInteger(artifact.revision) || artifact.revision < 1) issues.push(`${artifact.id} requires a positive integer revision`);
    const itemById = new Map();
    for (const item of Array.isArray(artifact.items) ? artifact.items : []) {
      if (!item || typeof item.id !== "string" || !item.id) {
        issues.push(`${artifact.id} has an item without id`);
        continue;
      }
      if (itemById.has(item.id)) issues.push(`${artifact.id} has duplicate item id ${item.id}`);
      checkLifecycleIdentity(issues, `${artifact.id}#${item.id}`, artifact.id, artifact.type, item.id);
      if (!(TRACEABILITY_ARTIFACT_ITEM_KINDS[artifact.type] ?? []).includes(item.kind)) issues.push(`${artifact.id}#${item.id} has invalid kind ${item.kind}`);
      if (item.kind === "accepted_risk" && (!item.accepted_by || !item.accepted_stage)) {
        issues.push(`${artifact.id}#${item.id} accepted risk requires accepted_by and accepted_stage`);
      } else if (item.kind === "accepted_risk" && !TRACEABILITY_ACCEPTED_RISK_STAGES.includes(item.accepted_stage)) {
        issues.push(`${artifact.id}#${item.id} accepted_stage must be review or release`);
      }
      itemById.set(item.id, item);
    }
    artifactById.set(artifact.id, { ...artifact, itemById });
  }

  function resolveTraceRef(owner, field, ref, { requireItem = false, reportResolutionIssues = true } = {}) {
    const result = { ref, label: traceRefLabel(ref), structureValid: false, artifact: null, item: null, current: false };
    if (typeof ref === "string") {
      issues.push(`${owner} ${field} contains unversioned reference ${ref}`);
      return result;
    }
    if (!ref || typeof ref !== "object" || Array.isArray(ref)) {
      issues.push(`${owner} ${field} contains malformed reference`);
      return result;
    }
    if (typeof ref.artifact_id !== "string" || !ref.artifact_id.trim()) {
      issues.push(`${owner} ${field} contains malformed artifact_id`);
      return result;
    }
    if (!Object.hasOwn(ref, "observed_revision")) {
      issues.push(`${owner} ${field} contains reference without observed_revision`);
      return result;
    }
    if (!Number.isInteger(ref.observed_revision) || ref.observed_revision < 1) {
      issues.push(`${owner} ${field} requires positive observed_revision`);
      return result;
    }
    if (requireItem && (typeof ref.item_id !== "string" || !ref.item_id.trim())) {
      issues.push(`${owner} ${field} requires non-empty item_id`);
      return result;
    }
    if (ref.item_id !== undefined && (typeof ref.item_id !== "string" || !ref.item_id.trim())) {
      issues.push(`${owner} ${field} contains malformed item_id`);
      return result;
    }
    if (!checkLocalReference(issues, `${owner} ${field}`, ref)) return result;
    result.structureValid = true;
    result.artifact = artifactById.get(ref.artifact_id) ?? null;
    if (!result.artifact) {
      if (reportResolutionIssues) issues.push(`${owner} ${field} references missing artifact ${ref.artifact_id}`);
      return result;
    }
    result.current = ref.observed_revision === result.artifact.revision;
    if (!result.current && reportResolutionIssues) {
      issues.push(`${owner} ${field} references stale ${ref.artifact_id}@${ref.observed_revision}; current revision is ${result.artifact.revision}`);
    }
    result.item = ref.item_id ? result.artifact.itemById.get(ref.item_id) ?? null : null;
    if (ref.item_id && !result.item && reportResolutionIssues) issues.push(`${owner} ${field} references missing item ${result.label}`);
    return result;
  }

  function inspectRefs(owner, field, refs, { requireItem = false } = {}) {
    if (!Array.isArray(refs)) {
      issues.push(`${owner} ${field} must be an array`);
      return [];
    }
    const hasStructured = refs.some((ref) => ref && typeof ref === "object" && !Array.isArray(ref));
    const hasUnversioned = refs.some((ref) => typeof ref === "string");
    if (hasStructured && hasUnversioned) issues.push(`${owner} ${field} cannot mix structured and unversioned refs`);
    return refs.map((ref) => resolveTraceRef(owner, field, ref, { requireItem }));
  }

  function itemRefKey(ref) {
    return JSON.stringify([ref.artifact_id, ref.observed_revision, ref.item_id]);
  }

  function copyItemRef(ref) {
    return {
      artifact_id: ref.artifact_id,
      item_id: ref.item_id,
      observed_revision: ref.observed_revision,
    };
  }

  function itemRefReaches(startRef, requiredRef) {
    if (!startRef?.item_id || !requiredRef?.item_id) return false;
    if (itemRefKey(startRef) === itemRefKey(requiredRef)) return true;
    const visited = new Set();
    const queue = [startRef];
    while (queue.length > 0) {
      const currentRef = queue.shift();
      const currentKey = itemRefKey(currentRef);
      if (visited.has(currentKey)) continue;
      visited.add(currentKey);
      const artifact = artifactById.get(currentRef.artifact_id);
      if (!artifact || currentRef.observed_revision !== artifact.revision) continue;
      const item = artifact.itemById.get(currentRef.item_id);
      const upstreamRefs = item?.upstream_refs
        ?? (artifact.type === "evidence" && artifact.itemById.size === 1 ? artifact.upstream_refs : []);
      for (const upstreamRef of upstreamRefs) {
        if (!upstreamRef || typeof upstreamRef !== "object" || Array.isArray(upstreamRef)) continue;
        const upstreamArtifact = artifactById.get(upstreamRef.artifact_id);
        if (!upstreamArtifact || upstreamRef.observed_revision !== upstreamArtifact.revision || !upstreamRef.item_id || !upstreamArtifact.itemById.has(upstreamRef.item_id)) continue;
        if (itemRefKey(upstreamRef) === itemRefKey(requiredRef)) return true;
        queue.push(upstreamRef);
      }
    }
    return false;
  }

  function evidenceReachesRequired(evidenceResolution, requiredRef) {
    return evidenceResolution?.structureValid && evidenceResolution.current && evidenceResolution.item
      ? itemRefReaches(evidenceResolution.ref, requiredRef)
      : false;
  }

  function subjectConnectsRequired(subjectResolution, requiredResolution, claimType) {
    if (!subjectResolution?.item || !requiredResolution?.item || !subjectResolution.current || !requiredResolution.current) return false;
    if (itemRefKey(subjectResolution.ref) === itemRefKey(requiredResolution.ref)) return true;
    if (
      claimType === "release"
      && subjectResolution.artifact.type === "release_readiness"
      && requiredResolution.artifact.id === subjectResolution.artifact.id
      && ["approval", "rollback"].includes(requiredResolution.item.kind)
    ) return true;
    return itemRefReaches(subjectResolution.ref, requiredResolution.ref) || itemRefReaches(requiredResolution.ref, subjectResolution.ref);
  }

  function subjectKindAllowed(claimType, resolution) {
    if (!resolution?.artifact || !resolution.item) return false;
    if (claimType === "completion") {
      return (resolution.artifact.type === "spec" && ["behavior", "acceptance"].includes(resolution.item.kind))
        || (resolution.artifact.type === "work_package" && resolution.item.kind === "task");
    }
    if (claimType === "merge") return resolution.artifact.type === "implementation" && resolution.item.kind === "change";
    if (claimType === "release") return resolution.artifact.type === "release_readiness" && resolution.item.kind === "check";
    return false;
  }

  for (const artifact of artifactById.values()) {
    inspectRefs(artifact.id, "upstream_refs", artifact.upstream_refs);
    for (const item of artifact.itemById.values()) {
      if (item.upstream_refs !== undefined) inspectRefs(`${artifact.id}#${item.id}`, "upstream_refs", item.upstream_refs, { requireItem: true });
    }
  }

  const claimById = new Map();
  const claimsBySubject = new Map();
  for (const claim of claims) {
    if (!claim || typeof claim.id !== "string" || !claim.id) {
      issues.push("traceability claim is missing id");
      continue;
    }
    if (claimById.has(claim.id)) issues.push(`duplicate traceability claim id ${claim.id}`);
    checkLifecycleIdentity(issues, claim.id, claim.id, "claim");
    if (!["completion", "merge", "release"].includes(claim.type)) issues.push(`${claim.id} has invalid claim type ${claim.type}`);
    if (!["supported", "blocked", "insufficient_evidence"].includes(claim.status)) issues.push(`${claim.id} has invalid claim status ${claim.status}`);
    const subjectResolutions = inspectRefs(claim.id, "subject_refs", claim.subject_refs, { requireItem: true });
    const evidenceResolutions = inspectRefs(claim.id, "evidence_refs", claim.evidence_refs, { requireItem: true });
    const blockerResolutions = inspectRefs(claim.id, "blocker_refs", claim.blocker_refs, { requireItem: true });
    const acceptedRiskResolutions = inspectRefs(claim.id, "accepted_risk_refs", claim.accepted_risk_refs, { requireItem: true });
    const findingRules = TRACEABILITY_CLAIM_FINDING_RULES[claim.type] ?? { blockers: false, acceptedRiskStages: [] };
    if (!Array.isArray(claim.subject_refs) || claim.subject_refs.length === 0) issues.push(`${claim.id} requires subject_refs`);
    if (claim.status === "supported" && (!Array.isArray(claim.evidence_refs) || claim.evidence_refs.length === 0)) issues.push(`${claim.id} supported claim requires evidence_refs`);
    if (claim.status === "supported" && Array.isArray(claim.blocker_refs) && claim.blocker_refs.length > 0) issues.push(`${claim.id} supported claim cannot retain blocker_refs`);
    if (claim.status === "blocked" && (!Array.isArray(claim.blocker_refs) || claim.blocker_refs.length === 0)) issues.push(`${claim.id} blocked claim requires blocker_refs`);
    if (!findingRules.blockers && Array.isArray(claim.blocker_refs) && claim.blocker_refs.length > 0) issues.push(`${claim.id} ${claim.type} claim cannot use blocker_refs`);
    if (findingRules.acceptedRiskStages.length === 0 && Array.isArray(claim.accepted_risk_refs) && claim.accepted_risk_refs.length > 0) issues.push(`${claim.id} ${claim.type} claim cannot use accepted_risk_refs`);
    for (const resolution of evidenceResolutions) {
      if (resolution.structureValid && resolution.artifact && resolution.current && (!resolution.item || resolution.artifact.type !== "evidence" || resolution.item.kind !== "evidence")) {
        issues.push(`${claim.id} evidence_refs must point to evidence items: ${resolution.label}`);
      }
    }
    for (const resolution of blockerResolutions) {
      if (resolution.structureValid && resolution.artifact && resolution.current && (!resolution.item || resolution.artifact.type !== "review" || resolution.item.kind !== "blocker")) {
        issues.push(`${claim.id} blocker_refs must point to review blocker items: ${resolution.label}`);
      }
    }
    for (const resolution of acceptedRiskResolutions) {
      if (resolution.structureValid && resolution.artifact && resolution.current && (!resolution.item || resolution.artifact.type !== "review" || resolution.item.kind !== "accepted_risk")) {
        issues.push(`${claim.id} accepted_risk_refs must point to accepted_risk items: ${resolution.label}`);
      } else if (
        resolution.structureValid
        && resolution.artifact?.type === "review"
        && resolution.item?.kind === "accepted_risk"
        && resolution.current
        && findingRules.acceptedRiskStages.length > 0
        && !findingRules.acceptedRiskStages.includes(resolution.item.accepted_stage)
      ) {
        issues.push(`${claim.id} accepted_risk_refs cannot use accepted_stage ${resolution.item.accepted_stage} for ${claim.type} claim: ${resolution.label}`);
      }
    }

    const allowedGapTypes = TRACEABILITY_CLAIM_GAP_TYPES[claim.type] ?? [];
    const applicableGapTypes = Array.isArray(claim.applicable_gap_types) ? claim.applicable_gap_types : [];
    const notApplicableGapTypes = Array.isArray(claim.not_applicable_gap_types) ? claim.not_applicable_gap_types : [];
    const notApplicableReasons = Array.isArray(claim.not_applicable_reasons) ? claim.not_applicable_reasons : [];
    const declaredGapTypes = [...applicableGapTypes, ...notApplicableGapTypes];
    const invalidGapTypes = declaredGapTypes.filter((gapType) => !allowedGapTypes.includes(gapType));
    const missingGapTypes = allowedGapTypes.filter((gapType) => !declaredGapTypes.includes(gapType));
    const overlappingGapTypes = applicableGapTypes.filter((gapType) => notApplicableGapTypes.includes(gapType));
    if (invalidGapTypes.length > 0) issues.push(`${claim.id} declares invalid gap types: ${[...new Set(invalidGapTypes)].join(", ")}`);
    if (missingGapTypes.length > 0) issues.push(`${claim.id} must classify claim gap types: ${missingGapTypes.join(", ")}`);
    if (overlappingGapTypes.length > 0) issues.push(`${claim.id} gap types cannot be both applicable and not applicable: ${[...new Set(overlappingGapTypes)].join(", ")}`);
    for (const gapType of notApplicableGapTypes) {
      const reason = notApplicableReasons.find((entry) => entry?.gap_type === gapType);
      if (!reason || typeof reason.reason !== "string" || !reason.reason || typeof reason.evidence !== "string" || !reason.evidence) {
        issues.push(`${claim.id} not-applicable ${gapType} requires reason and evidence`);
      }
    }

    const requiredRefs = Array.isArray(claim.required_refs) ? claim.required_refs : [];
    const claimGaps = [];
    const supportGapKeys = new Set();
    const resolvedRequiredRefs = [];
    let requiredStructureInvalid = false;
    for (const gapType of applicableGapTypes) {
      const entries = requiredRefs.filter((entry) => entry?.gap_type === gapType);
      if (entries.length === 0) {
        issues.push(`${claim.id} applicable ${gapType} requires exact required_refs item_ref`);
        requiredStructureInvalid = true;
      }
    }
    for (const entry of requiredRefs) {
      if (!entry || !applicableGapTypes.includes(entry.gap_type)) {
        issues.push(`${claim.id} required_refs contains non-applicable gap type ${entry?.gap_type ?? "missing"}`);
        requiredStructureInvalid = true;
        continue;
      }
      const ref = entry.item_ref;
      const field = `required_refs[${entry.gap_type}].item_ref`;
      const resolution = resolveTraceRef(claim.id, field, ref, { requireItem: true, reportResolutionIssues: false });
      if (!resolution.structureValid) {
        requiredStructureInvalid = true;
        continue;
      }
      const kindAllowed = resolution.item && (TRACEABILITY_GAP_ITEM_KINDS[entry.gap_type] ?? []).includes(resolution.item.kind);
      if (!resolution.artifact || !resolution.item || !resolution.current || !kindAllowed) {
        claimGaps.push({ gap_type: entry.gap_type, required_by_claim: claim.id, missing_item_ref: copyItemRef(ref), stage: claim.type === "merge" ? "review" : claim.type });
        continue;
      }
      resolvedRequiredRefs.push({ entry, resolution });
      if (["acceptance", "verification"].includes(entry.gap_type) && !evidenceResolutions.some((evidenceResolution) => evidenceReachesRequired(evidenceResolution, ref))) {
        claimGaps.push({ gap_type: entry.gap_type, required_by_claim: claim.id, missing_item_ref: copyItemRef(ref), stage: claim.type === "merge" ? "review" : claim.type });
        supportGapKeys.add(`${entry.gap_type}:${itemRefKey(ref)}`);
        if (claim.status === "supported") issues.push(`${claim.id} evidence_refs cannot reach required ${entry.gap_type} ${resolution.label}`);
      }
    }
    for (const subjectResolution of subjectResolutions) {
      if (!subjectResolution.structureValid || !subjectResolution.artifact || !subjectResolution.item || !subjectResolution.current) continue;
      if (!subjectKindAllowed(claim.type, subjectResolution)) {
        issues.push(`${claim.id} subject_refs has invalid ${claim.type} subject: ${subjectResolution.label}`);
        continue;
      }
      if (resolvedRequiredRefs.length > 0 && !resolvedRequiredRefs.some(({ resolution }) => subjectConnectsRequired(subjectResolution, resolution, claim.type))) {
        issues.push(`${claim.id} subject_refs are disconnected from required_refs: ${subjectResolution.label}`);
      }
    }
    const validSubjects = subjectResolutions.filter((resolution) => resolution.structureValid && resolution.artifact && resolution.item && resolution.current && subjectKindAllowed(claim.type, resolution));
    for (const { entry, resolution } of resolvedRequiredRefs) {
      if (validSubjects.length > 0 && !validSubjects.some((subjectResolution) => subjectConnectsRequired(subjectResolution, resolution, claim.type))) {
        issues.push(`${claim.id} required_refs[${entry.gap_type}] are disconnected from subject_refs: ${resolution.label}`);
      }
    }
    for (const blockerResolution of blockerResolutions) {
      if (
        blockerResolution.structureValid
        && blockerResolution.artifact?.type === "review"
        && blockerResolution.item?.kind === "blocker"
        && blockerResolution.current
        && validSubjects.length > 0
        && !validSubjects.some((subjectResolution) => subjectConnectsRequired(subjectResolution, blockerResolution, claim.type))
      ) {
        issues.push(`${claim.id} blocker_refs are disconnected from subject_refs: ${blockerResolution.label}`);
      }
    }
    for (const riskResolution of acceptedRiskResolutions) {
      if (
        riskResolution.structureValid
        && riskResolution.artifact?.type === "review"
        && riskResolution.item?.kind === "accepted_risk"
        && riskResolution.current
        && validSubjects.length > 0
        && !validSubjects.some((subjectResolution) => subjectConnectsRequired(subjectResolution, riskResolution, claim.type))
      ) {
        issues.push(`${claim.id} accepted_risk_refs are disconnected from subject_refs: ${riskResolution.label}`);
      }
    }
    const declaredBlockerKeys = new Set(blockerResolutions.filter((resolution) => resolution.structureValid).map((resolution) => itemRefKey(resolution.ref)));
    const declaredRiskKeys = new Set(acceptedRiskResolutions.filter((resolution) => resolution.structureValid).map((resolution) => itemRefKey(resolution.ref)));
    for (const artifact of artifactById.values()) {
      if (artifact.type !== "review") continue;
      for (const item of artifact.itemById.values()) {
        if (!["blocker", "accepted_risk"].includes(item.kind)) continue;
        if (item.kind === "blocker" && !findingRules.blockers) continue;
        if (item.kind === "accepted_risk" && !findingRules.acceptedRiskStages.includes(item.accepted_stage)) continue;
        const ref = { artifact_id: artifact.id, item_id: item.id, observed_revision: artifact.revision };
        const resolution = { artifact, item, ref, current: true, structureValid: true, label: traceRefLabel(ref) };
        if (!validSubjects.some((subjectResolution) => subjectConnectsRequired(subjectResolution, resolution, claim.type))) continue;
        if (item.kind === "blocker" && !declaredBlockerKeys.has(itemRefKey(ref))) issues.push(`${claim.id} omits connected blocker_refs: ${resolution.label}`);
        if (item.kind === "accepted_risk" && !declaredRiskKeys.has(itemRefKey(ref))) issues.push(`${claim.id} omits connected accepted_risk_refs: ${resolution.label}`);
      }
    }
    for (const gap of claimGaps) {
      gaps.push(gap);
      const missingLabel = traceRefLabel(gap.missing_item_ref);
      if (claim.status === "supported" && !supportGapKeys.has(`${gap.gap_type}:${itemRefKey(gap.missing_item_ref)}`)) issues.push(`${claim.id} supported claim has ${gap.gap_type} gap at ${missingLabel}`);
    }
    if (claim.status === "insufficient_evidence" && claimGaps.length === 0 && !requiredStructureInvalid) issues.push(`${claim.id} insufficient_evidence claim requires at least one structured gap`);

    const subjectKeys = subjectResolutions.filter((resolution) => resolution.structureValid).map((resolution) => itemRefKey(resolution.ref));
    const uniqueSubjectKeys = [...new Set(subjectKeys)].sort();
    if (uniqueSubjectKeys.length !== subjectKeys.length) {
      const seenSubjectKeys = new Set();
      let duplicateLabel = "unknown";
      for (const resolution of subjectResolutions) {
        if (!resolution.structureValid) continue;
        const key = itemRefKey(resolution.ref);
        if (seenSubjectKeys.has(key)) {
          duplicateLabel = resolution.label;
          break;
        }
        seenSubjectKeys.add(key);
      }
      issues.push(`${claim.id} subject_refs contains duplicate ref ${duplicateLabel}`);
    }
    const subjectKey = JSON.stringify([claim.type, uniqueSubjectKeys]);
    const priorClaims = claimsBySubject.get(subjectKey) ?? [];
    for (const prior of priorClaims) {
      if (prior.status === claim.status) continue;
      const supersedes = new Set(claim.supersedes_claim_refs ?? []);
      if (!supersedes.has(prior.id)) {
        const subjectLabels = [...new Set(subjectResolutions.filter((resolution) => resolution.structureValid).map((resolution) => resolution.label))].sort();
        issues.push(`contradictory ${claim.type} claims for ${subjectLabels.join(", ")} require supersedes_claim_refs`);
        break;
      }
    }
    priorClaims.push(claim);
    claimsBySubject.set(subjectKey, priorClaims);
    claimById.set(claim.id, claim);
  }
  for (const claim of claims) {
    for (const ref of claim.supersedes_claim_refs ?? []) {
      if (!claimById.has(ref)) issues.push(`${claim.id} supersedes missing claim ${ref}`);
    }
  }
  return { issues, gaps };
}

export function inspectTraceabilityScenario(scenario) {
  return inspectTraceabilityScenarioResult(scenario).issues;
}

function validateLifecycleTraceabilityContract(root, manifest, errors) {
  const active = manifest?.name === "agent-spectrum-kernel";
  const checks = { active, contractPresent: false, fixturePresent: false, skills: [], scenarios: [] };
  if (!active) return checks;
  checks.contractPresent = existsSync(resolve(root, LIFECYCLE_TRACEABILITY_CONTRACT_PATH));
  checks.fixturePresent = existsSync(resolve(root, LIFECYCLE_TRACEABILITY_FIXTURE_PATH));
  if (!checks.contractPresent) fail(errors, "lifecycle traceability", `canonical contract is missing: ${LIFECYCLE_TRACEABILITY_CONTRACT_PATH}`);
  if (!checks.fixturePresent) fail(errors, "lifecycle traceability", `fixture is missing: ${LIFECYCLE_TRACEABILITY_FIXTURE_PATH}`);
  if (!manifest?.docs?.includes(LIFECYCLE_TRACEABILITY_CONTRACT_PATH) || !manifest?.docs?.includes(LIFECYCLE_TRACEABILITY_FIXTURE_PATH)) {
    fail(errors, "lifecycle traceability", "manifest.json.docs must list the traceability contract and fixture");
  }
  if (!checks.contractPresent || !checks.fixturePresent) return checks;
  const contract = readFileSync(resolve(root, LIFECYCLE_TRACEABILITY_CONTRACT_PATH), "utf8");
  for (const phrase of ["Stable reference model", "observed_revision", "Claim record", "insufficient evidence", "Trivial or localized", "observed facts", "never waives", "upstream_refs` remains the canonical", "must not be mixed", "same resolver rules", "collision-free tuple", "multiple items must define", "Completion subjects", "Every resolved required ref", "Finding fields are claim-type restricted", "completion claims forbid both `blocker_refs` and `accepted_risk_refs`", "Finding closure uses the same claim-type rules", "completion claims do not consume later Review findings", "accepted_stage` of `review` or `release", "sorted set of collision-free subject tuples", "duplicate subject refs are invalid", "sibling exception", "must reach the exact required item", "kind is `blocker`", "missing_item_ref: undeclared", "Structured gaps", "non-empty `expected_errors`", "Required scenario IDs", "accepted_by", "acceptance`, `verification`, `review`, `approval`, and `rollback", "Release Readiness", "No central server"]) {
    if (!contract.toLowerCase().includes(phrase.toLowerCase())) fail(errors, "lifecycle traceability", `${LIFECYCLE_TRACEABILITY_CONTRACT_PATH} is missing ${phrase}`);
  }
  for (const path of TRACEABILITY_SKILL_PATHS) {
    const text = existsSync(resolve(root, path)) ? readFileSync(resolve(root, path), "utf8") : "";
    const referencesContract = text.includes(LIFECYCLE_TRACEABILITY_CONTRACT_PATH);
    checks.skills.push({ path, referencesContract, ok: referencesContract });
    if (!referencesContract) fail(errors, "lifecycle traceability", `${path} must reference ${LIFECYCLE_TRACEABILITY_CONTRACT_PATH}`);
  }
  let fixture;
  try {
    fixture = JSON.parse(readFileSync(resolve(root, LIFECYCLE_TRACEABILITY_FIXTURE_PATH), "utf8"));
  } catch (error) {
    fail(errors, "lifecycle traceability", `${LIFECYCLE_TRACEABILITY_FIXTURE_PATH} is not valid JSON: ${error.message}`);
    return checks;
  }
  const requiredScenarios = new Map(REQUIRED_TRACEABILITY_SCENARIOS);
  for (const scenario of fixture.scenarios ?? []) {
    const requiredOutcomeIssue = traceabilityRequiredOutcomeIssue(scenario);
    if (requiredOutcomeIssue) fail(errors, "lifecycle traceability", requiredOutcomeIssue);
    requiredScenarios.delete(scenario.id);
    const { issues, gaps } = inspectTraceabilityScenarioResult(scenario);
    const issueExpectationOk = traceabilityScenarioMatchesExpectation(scenario, issues);
    const gapsOk = lifecycleValuesEqual(gaps, scenario.expected_gaps ?? []);
    const ok = issueExpectationOk && gapsOk;
    checks.scenarios.push({ id: scenario.id, expected: scenario.expected, issues, gaps, ok });
    if (!ok) fail(errors, "lifecycle traceability", `scenario ${scenario.id} did not match expectation: issues=${issues.join("; ") || "none"}; gaps=${JSON.stringify(gaps)}`);
  }
  if (requiredScenarios.size > 0) fail(errors, "lifecycle traceability", `missing scenarios: ${[...requiredScenarios.keys()].join(", ")}`);
  return checks;
}

function validateReviewSignalRegistry(root, manifest, errors) {
  const path = "schemas/review-signal-gate-map.json";
  const absolutePath = resolve(root, path);
  const active = manifest?.name === "agent-spectrum-kernel";
  const checks = { active, present: existsSync(absolutePath), schemaListed: manifest?.schemas?.includes(path) === true, baseline: false, final: false, gates: false, heavyGates: false, signals: false, coverage: false, findings: false, pluginProjection: false };
  if (!active) {
    return checks;
  }
  if (!checks.present) {
    fail(errors, "review signal registry", `canonical registry is missing: ${path}`);
    return checks;
  }
  if (!checks.schemaListed) {
    fail(errors, "review signal registry", `manifest.json.schemas must list ${path}`);
  }
  let registry;
  try {
    registry = JSON.parse(readFileSync(absolutePath, "utf8"));
  } catch (error) {
    fail(errors, "review signal registry", `${path} is not valid JSON: ${error.message}`);
    return checks;
  }
  const baseline = registry.baseline_gate;
  checks.baseline = registry.registry_version === 2
    && baseline?.gate === "review-ai-quality"
    && baseline?.required_when === "evaluative_review_requested"
    && baseline?.result_cardinality === "exactly_one"
    && baseline?.missing_target_status === "insufficient_evidence"
    && baseline?.signal_independent === true;
  if (!checks.baseline) {
    fail(errors, "review signal registry", `${path}.baseline_gate must define the signal-independent exactly-one review-ai-quality result`);
  }
  const finalGate = registry.final_gate;
  checks.final = finalGate?.gate === "review-final-merge-gate"
    && finalGate?.required_when === "final_decision_requested"
    && finalGate?.must_run_last === true;
  if (!checks.final) {
    fail(errors, "review signal registry", `${path}.final_gate must define the requested-only final review decision`);
  }
  const selectedGates = Array.isArray(registry.signal_selected_gates) ? registry.signal_selected_gates : [];
  const heavyGates = Array.isArray(registry.heavy_gates) ? registry.heavy_gates : [];
  const signalToGates = registry.signal_to_gates && typeof registry.signal_to_gates === "object" ? registry.signal_to_gates : {};
  checks.gates = selectedGates.length === Object.keys(REVIEW_SIGNAL_GATE_REQUIREMENTS).length
    && new Set(selectedGates).size === selectedGates.length
    && selectedGates.every((gate) => Object.hasOwn(REVIEW_SIGNAL_GATE_REQUIREMENTS, gate))
    && !selectedGates.includes("review-ai-quality")
    && !selectedGates.includes("review-final-merge-gate");
  if (!checks.gates) {
    fail(errors, "review signal registry", `${path}.signal_selected_gates must contain the canonical additional gate set`);
  }
  checks.heavyGates = JSON.stringify(heavyGates) === JSON.stringify(REVIEW_HEAVY_GATES)
    && heavyGates.every((gate) => selectedGates.includes(gate))
    && !heavyGates.includes("review-ai-quality");
  if (!checks.heavyGates) {
    fail(errors, "review signal registry", `${path}.heavy_gates must preserve the canonical over-processing subset`);
  }
  checks.signals = Object.entries(signalToGates).every(([signal, gates]) => typeof signal === "string" && signal.length > 0 && Array.isArray(gates) && gates.length > 0 && gates.every((gate) => selectedGates.includes(gate)));
  if (!checks.signals) {
    fail(errors, "review signal registry", `${path}.signal_to_gates contains an empty, unknown, or invalid mapping`);
  }
  const missingCoverage = Object.entries(REVIEW_SIGNAL_GATE_REQUIREMENTS).flatMap(([gate, signals]) => signals.filter((signal) => !Array.isArray(signalToGates[signal]) || !signalToGates[signal].includes(gate)));
  checks.coverage = missingCoverage.length === 0;
  if (!checks.coverage) {
    fail(errors, "review signal registry", `${path} is missing router trigger coverage: ${missingCoverage.join(", ")}`);
  }
  const findingContract = registry.finding_contract;
  checks.findings = JSON.stringify(findingContract?.required_fields) === JSON.stringify(["finding_id", "severity", "merge_blocker", "practical_impact", "trigger_or_failure_trace", "evidence_location", "required_post_fix_condition"])
    && JSON.stringify(findingContract?.optional_fields) === JSON.stringify(["category"])
    && JSON.stringify(findingContract?.severity_order) === JSON.stringify(["blocker", "major", "minor", "nit"])
    && JSON.stringify(findingContract?.impact_order) === JSON.stringify(["merge_blocker_true_first", "severity_order", "finding_id_code_unit"])
    && findingContract?.omit_empty_category_sections === true;
  if (!checks.findings) {
    fail(errors, "review signal registry", `${path}.finding_contract must preserve the closed impact-ordered finding contract`);
  }
  const pluginPath = "adapters/claude-code/plugin/contracts/review-signal-gate-map.json";
  const pluginAbsolutePath = resolve(root, pluginPath);
  if (!existsSync(pluginAbsolutePath)) {
    fail(errors, "review signal registry", `Claude plugin registry projection is missing: ${pluginPath}`);
  } else {
    try {
      const pluginRegistry = JSON.parse(readFileSync(pluginAbsolutePath, "utf8"));
      checks.pluginProjection = JSON.stringify(pluginRegistry) === JSON.stringify(registry);
    } catch {
      checks.pluginProjection = false;
    }
    if (!checks.pluginProjection) {
      fail(errors, "review signal registry", `Claude plugin registry projection must match ${path}: ${pluginPath}`);
    }
  }
  return checks;
}

function validateSkills(root, skillDirectories, errors) {
  const checks = [];

  for (const skill of skillDirectories) {
    const skillPath = `skills/${skill}/SKILL.md`;
    const absolutePath = resolve(root, skillPath);
    if (!existsSync(absolutePath)) {
      fail(errors, "skills", `Skill directory is missing SKILL.md: skills/${skill}`);
      continue;
    }

    const text = readFileSync(absolutePath, "utf8");
    const frontmatter = parseFrontmatter(text);
    const missing = REQUIRED_SKILL_SIGNALS
      .filter((signal) => !signal.test({ text, frontmatter }))
      .map((signal) => signal.label);

    const declaredName = frontmatter.get("name");
    const nameOk = declaredName === skill;
    if (!nameOk) {
      fail(errors, "skills", `${skillPath} frontmatter name '${declaredName ?? "missing"}' does not match directory '${skill}'`);
    }
    if (missing.length > 0) {
      fail(errors, "skills", `${skillPath} is missing required section signals: ${missing.join(", ")}`);
    }

    checks.push({
      path: skillPath,
      words: countWords(text),
      nameOk,
      missing,
    });
  }

  return checks;
}

function validateContextMetadata(root, errors) {
  const checks = [];

  for (const path of CONTEXT_METADATA_FILES) {
    const absolutePath = resolve(root, path);
    if (!existsSync(absolutePath)) {
      continue;
    }

    const frontmatter = parseFrontmatter(readFileSync(absolutePath, "utf8"));
    const missing = REQUIRED_CONTEXT_METADATA_FIELDS.filter((field) => !frontmatter.has(field));
    const status = frontmatter.get("context_status") ?? "missing";
    const statusOk = ALLOWED_CONTEXT_STATUSES.has(status);

    if (missing.length > 0) {
      fail(errors, "context metadata", `${path} is missing context metadata fields: ${missing.join(", ")}`);
    }
    if (!statusOk) {
      fail(errors, "context metadata", `${path} has invalid context_status '${status}'`);
    }

    checks.push({
      path,
      status,
      metadataOk: missing.length === 0 && statusOk,
    });
  }

  return checks;
}

function validateImprovementLedger(root, errors) {
  const checks = [];
  const absolutePath = resolve(root, IMPROVEMENT_LEDGER_PATH);
  if (!existsSync(absolutePath)) {
    return checks;
  }

  const errorCountBefore = errors.length;
  const text = readFileSync(absolutePath, "utf8");
  const frontmatter = parseFrontmatter(text);
  const missing = REQUIRED_LEDGER_METADATA_FIELDS.filter((field) => !frontmatter.has(field));
  const status = frontmatter.get("ledger_status") ?? "missing";
  const statusOk = ALLOWED_LEDGER_STATUSES.has(status);
  const rows = parseImprovementLedgerRows(text);

  if (missing.length > 0) {
    fail(errors, "improvement ledger", `${IMPROVEMENT_LEDGER_PATH} is missing ledger metadata fields: ${missing.join(", ")}`);
  }
  if (!statusOk) {
    fail(errors, "improvement ledger", `${IMPROVEMENT_LEDGER_PATH} has invalid ledger_status '${status}'`);
  }

  if (status === "template") {
    if (rows.length > 0) {
      fail(errors, "improvement ledger", `${IMPROVEMENT_LEDGER_PATH} has ledger_status 'template' but contains project ledger rows`);
    }
  } else if (status === "active" || status === "archived") {
    validateImprovementLedgerRows(rows, status, errors);
  }

  checks.push({
    path: IMPROVEMENT_LEDGER_PATH,
    status,
    rowCount: rows.length,
    metadataOk: missing.length === 0 && statusOk,
    validationOk: errors.length === errorCountBefore,
  });

  return checks;
}

function validateDomainRuleLedger(root, errors) {
  const checks = [];
  const absolutePath = resolve(root, DOMAIN_RULE_LEDGER_PATH);
  if (!existsSync(absolutePath)) {
    return checks;
  }

  const errorCountBefore = errors.length;
  const text = readFileSync(absolutePath, "utf8");
  const frontmatter = parseFrontmatter(text);
  const missing = REQUIRED_DOMAIN_RULE_METADATA_FIELDS.filter((field) => !frontmatter.has(field));
  const status = frontmatter.get("ledger_status") ?? "missing";
  const statusOk = ALLOWED_DOMAIN_RULE_LEDGER_STATUSES.has(status);
  const rows = parseDomainRuleLedgerRows(text, errors);

  if (missing.length > 0) {
    fail(errors, "domain rule ledger", `${DOMAIN_RULE_LEDGER_PATH} is missing ledger metadata fields: ${missing.join(", ")}`);
  }
  if (!statusOk) {
    fail(errors, "domain rule ledger", `${DOMAIN_RULE_LEDGER_PATH} has invalid ledger_status '${status}'`);
  }

  if (status === "template") {
    if (rows.length > 0) {
      fail(errors, "domain rule ledger", `${DOMAIN_RULE_LEDGER_PATH} has ledger_status 'template' but contains project domain rule rows`);
    }
  } else if (status === "active" || status === "archived") {
    validateDomainRuleLedgerRows(rows, status, errors);
  }

  checks.push({
    path: DOMAIN_RULE_LEDGER_PATH,
    status,
    rowCount: rows.length,
    metadataOk: missing.length === 0 && statusOk,
    validationOk: errors.length === errorCountBefore,
  });

  return checks;
}

function parseDomainRuleLedgerRows(text, errors) {
  const rows = [];
  const lines = text.split(/\r?\n/);
  let currentSection = null;
  let inHtmlComment = false;

  for (let index = 0; index < lines.length; index += 1) {
    const trimmedLine = lines[index].trim();
    if (trimmedLine.startsWith("<!--")) {
      inHtmlComment = !trimmedLine.includes("-->");
      continue;
    }
    if (inHtmlComment) {
      if (trimmedLine.includes("-->")) {
        inHtmlComment = false;
      }
      continue;
    }

    const heading = lines[index].match(/^##\s+(.+?)\s*$/);
    if (heading) {
      currentSection = heading[1];
      continue;
    }

    if (!DOMAIN_RULE_ENTRY_SECTIONS.has(currentSection) || !lines[index].trim().startsWith("|")) {
      continue;
    }

    const headers = splitMarkdownTableRow(lines[index]);
    if (!isDomainRuleEntryHeader(headers)) {
      if (!isMarkdownSeparatorRow(headers)) {
        const missingFields = missingDomainRuleHeaderFields(headers);
        fail(
          errors,
          "domain rule ledger",
          `${DOMAIN_RULE_LEDGER_PATH}:${index + 1} has malformed domain rule table header; missing required fields: ${missingFields.join(", ")}`,
        );
        let rowIndex = index + 1;
        while (rowIndex < lines.length && lines[rowIndex].trim().startsWith("|")) {
          rowIndex += 1;
        }
        index = rowIndex - 1;
      }
      continue;
    }

    let rowIndex = index + 1;
    if (rowIndex < lines.length && isMarkdownSeparatorRow(splitMarkdownTableRow(lines[rowIndex]))) {
      rowIndex += 1;
    }

    while (rowIndex < lines.length && lines[rowIndex].trim().startsWith("|")) {
      const cells = splitMarkdownTableRow(lines[rowIndex]);
      if (!isMarkdownSeparatorRow(cells)) {
        const values = new Map();
        headers.forEach((header, headerIndex) => {
          values.set(normalizeLedgerField(header), cells[headerIndex]?.trim() ?? "");
        });
        if ([...values.values()].some(Boolean)) {
          rows.push({
            line: rowIndex + 1,
            section: currentSection,
            values,
          });
        }
      }
      rowIndex += 1;
    }

    index = rowIndex - 1;
  }

  return rows;
}

function isDomainRuleEntryHeader(headers) {
  const normalizedHeaders = new Set(headers.map(normalizeLedgerField));
  return REQUIRED_DOMAIN_RULE_FIELDS.every((field) => normalizedHeaders.has(normalizeLedgerField(field)));
}

function missingDomainRuleHeaderFields(headers) {
  const normalizedHeaders = new Set(headers.map(normalizeLedgerField));
  return REQUIRED_DOMAIN_RULE_FIELDS.filter((field) => !normalizedHeaders.has(normalizeLedgerField(field)));
}

function domainRuleValue(row, field) {
  return row.values.get(normalizeLedgerField(field)) ?? "";
}

function validateDomainRuleLedgerRows(rows, ledgerStatus, errors) {
  const ids = new Map();

  for (const row of rows) {
    const rowLabel = `${DOMAIN_RULE_LEDGER_PATH}:${row.line}`;
    const missingRequiredFields = REQUIRED_DOMAIN_RULE_FIELDS.filter((field) => domainRuleValue(row, field) === "");
    if (missingRequiredFields.length > 0) {
      fail(errors, "domain rule ledger", `${rowLabel} is missing required fields: ${missingRequiredFields.join(", ")}`);
    }

    const id = domainRuleValue(row, "ID");
    if (id && !/^DR-\d{4}$/.test(id)) {
      fail(errors, "domain rule ledger", `${rowLabel} has invalid ID '${id}'; expected DR-0001 style`);
    }
    if (id) {
      if (ids.has(id)) {
        fail(errors, "domain rule ledger", `${rowLabel} duplicates domain rule ID '${id}' first used at ${DOMAIN_RULE_LEDGER_PATH}:${ids.get(id)}`);
      } else {
        ids.set(id, row.line);
      }
    }

    const evidenceStatus = domainRuleValue(row, "Evidence status");
    if (evidenceStatus && !ALLOWED_DOMAIN_RULE_EVIDENCE_STATUSES.has(evidenceStatus)) {
      fail(errors, "domain rule ledger", `${rowLabel} has invalid Evidence status '${evidenceStatus}'`);
    }

    const authorityStatus = domainRuleValue(row, "Authority status");
    if (authorityStatus && !ALLOWED_DOMAIN_RULE_AUTHORITY_STATUSES.has(authorityStatus)) {
      fail(errors, "domain rule ledger", `${rowLabel} has invalid Authority status '${authorityStatus}'`);
    }

    const recordState = domainRuleValue(row, "Record state");
    if (recordState && !ALLOWED_DOMAIN_RULE_RECORD_STATES.has(recordState)) {
      fail(errors, "domain rule ledger", `${rowLabel} has invalid Record state '${recordState}'`);
    }

    const lastChecked = domainRuleValue(row, "Last checked");
    if (lastChecked && !isIsoDate(lastChecked)) {
      fail(errors, "domain rule ledger", `${rowLabel} has invalid Last checked '${lastChecked}'; expected YYYY-MM-DD`);
    }

    if (ledgerStatus === "active" && evidenceStatus === "Hypothesis" && /\bconstraint\b/i.test(domainRuleValue(row, "Used by"))) {
      fail(errors, "domain rule ledger", `${rowLabel} uses a Hypothesis rule as a constraint; hypotheses may only generate questions or warnings`);
    }
  }
}

function parseImprovementLedgerRows(text) {
  const rows = [];
  const lines = text.split(/\r?\n/);
  let currentSection = null;

  for (let index = 0; index < lines.length; index += 1) {
    const heading = lines[index].match(/^##\s+(.+?)\s*$/);
    if (heading) {
      currentSection = heading[1];
      continue;
    }

    if (!LEDGER_ENTRY_SECTIONS.has(currentSection) || !lines[index].trim().startsWith("|")) {
      continue;
    }

    const headers = splitMarkdownTableRow(lines[index]);
    if (!isLedgerEntryHeader(headers)) {
      continue;
    }

    let rowIndex = index + 1;
    if (rowIndex < lines.length && isMarkdownSeparatorRow(splitMarkdownTableRow(lines[rowIndex]))) {
      rowIndex += 1;
    }

    while (rowIndex < lines.length && lines[rowIndex].trim().startsWith("|")) {
      const cells = splitMarkdownTableRow(lines[rowIndex]);
      if (!isMarkdownSeparatorRow(cells)) {
        const values = new Map();
        headers.forEach((header, headerIndex) => {
          values.set(normalizeLedgerField(header), cells[headerIndex]?.trim() ?? "");
        });
        if ([...values.values()].some(Boolean)) {
          rows.push({
            line: rowIndex + 1,
            section: currentSection,
            values,
          });
        }
      }
      rowIndex += 1;
    }

    index = rowIndex - 1;
  }

  return rows;
}

function splitMarkdownTableRow(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|")) {
    return [];
  }

  const withoutOuterPipes = trimmed.replace(/^\|/, "").replace(/\|$/, "");
  return withoutOuterPipes.split("|").map((cell) => cell.trim());
}

function isMarkdownSeparatorRow(cells) {
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function isLedgerEntryHeader(headers) {
  const normalizedHeaders = new Set(headers.map(normalizeLedgerField));
  return LEDGER_TABLE_FIELDS.every((field) => normalizedHeaders.has(normalizeLedgerField(field)));
}

function normalizeLedgerField(field) {
  return field.toLowerCase().replace(/\s+/g, " ").trim();
}

function ledgerValue(row, field) {
  return row.values.get(normalizeLedgerField(field)) ?? "";
}

function validateImprovementLedgerRows(rows, ledgerStatus, errors) {
  const ids = new Map();
  const today = currentIsoDate();

  for (const row of rows) {
    const rowLabel = `${IMPROVEMENT_LEDGER_PATH}:${row.line}`;
    const missingRequiredFields = REQUIRED_LEDGER_FIELDS.filter((field) => ledgerValue(row, field) === "");
    if (missingRequiredFields.length > 0) {
      fail(errors, "improvement ledger", `${rowLabel} is missing required fields: ${missingRequiredFields.join(", ")}`);
    }

    const id = ledgerValue(row, "ID");
    if (id && !/^IMP-\d{4}$/.test(id)) {
      fail(errors, "improvement ledger", `${rowLabel} has invalid ID '${id}'; expected IMP-0001 style`);
    }
    if (id) {
      if (ids.has(id)) {
        fail(errors, "improvement ledger", `${rowLabel} duplicates ledger ID '${id}' first used at ${IMPROVEMENT_LEDGER_PATH}:${ids.get(id)}`);
      } else {
        ids.set(id, row.line);
      }
    }

    const status = ledgerValue(row, "Status");
    if (status && !ALLOWED_LEDGER_ROW_STATUSES.has(status)) {
      fail(errors, "improvement ledger", `${rowLabel} has invalid Status '${status}'`);
    }

    const decision = ledgerValue(row, "Decision");
    if (decision && !ALLOWED_LEDGER_DECISIONS.has(decision)) {
      fail(errors, "improvement ledger", `${rowLabel} has invalid Decision '${decision}'`);
    }

    validateLedgerDates(row, rowLabel, ledgerStatus, today, errors);
    validateLedgerConversion(row, rowLabel, errors);
  }
}

function validateLedgerDates(row, rowLabel, ledgerStatus, today, errors) {
  const status = ledgerValue(row, "Status");
  const createdDate = ledgerValue(row, "Created date");
  const refreshDate = ledgerValue(row, "Refresh date");

  if (createdDate && !isIsoDate(createdDate)) {
    fail(errors, "improvement ledger", `${rowLabel} has invalid Created date '${createdDate}'; expected YYYY-MM-DD`);
  }
  if (refreshDate && !isIsoDate(refreshDate)) {
    fail(errors, "improvement ledger", `${rowLabel} has invalid Refresh date '${refreshDate}'; expected YYYY-MM-DD`);
  }
  if (
    ledgerStatus === "active"
    && refreshDate
    && isIsoDate(refreshDate)
    && refreshDate < today
    && !LEDGER_REFRESH_EXEMPT_STATUSES.has(status)
  ) {
    fail(errors, "improvement ledger", `${rowLabel} is past its Refresh date '${refreshDate}' and must be marked stale or reviewed`);
  }
}

function validateLedgerConversion(row, rowLabel, errors) {
  const status = ledgerValue(row, "Status");
  const decision = ledgerValue(row, "Decision");
  const evidence = ledgerValue(row, "Evidence");
  const preventionTarget = ledgerValue(row, "Prevention target");
  const proposedRuleOrCheck = ledgerValue(row, "Proposed rule or check");
  const closeCondition = ledgerValue(row, "Close condition");
  const isRuleConversion = status === "converted_to_rule" || decision === "convert_to_rule";
  const isCheckConversion = status === "converted_to_check" || decision === "convert_to_check";

  if (!isRuleConversion && !isCheckConversion) {
    return;
  }

  if (!preventionTarget) {
    fail(errors, "improvement ledger", `${rowLabel} conversion row is missing Prevention target`);
  }
  if (!proposedRuleOrCheck) {
    fail(errors, "improvement ledger", `${rowLabel} conversion row is missing Proposed rule or check evidence`);
  }
  if (WEAK_EVIDENCE_PATTERN.test(evidence)) {
    fail(errors, "improvement ledger", `${rowLabel} converts weak evidence; use needs_more_evidence until evidence is stronger`);
  }
  if (isCheckConversion && !EXECUTABLE_CHECK_TARGET_PATTERN.test(`${preventionTarget} ${proposedRuleOrCheck} ${closeCondition}`)) {
    fail(errors, "improvement ledger", `${rowLabel} converted_to_check row must name an executable check target such as validation script, lint, test, check, or CI`);
  }
}

function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function currentIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function collectMarkdownFiles(root) {
  const files = [];

  function walk(path) {
    const absolutePath = resolve(root, path);
    if (!existsSync(absolutePath)) {
      return;
    }
    const stat = statSync(absolutePath);
    if (stat.isDirectory()) {
      for (const entry of readdirSync(absolutePath).sort()) {
        walk(`${path}/${entry}`);
      }
      return;
    }
    if (path.endsWith(".md")) {
      if (path === GENERATED_REPORT_PATH) {
        return;
      }
      files.push(path);
    }
  }

  for (const path of MAINTAINED_SCAN_ROOTS) {
    walk(path);
  }

  return files;
}

function collectFiles(root, paths) {
  const files = [];

  function walk(path) {
    const absolutePath = resolve(root, path);
    if (!existsSync(absolutePath)) {
      return;
    }
    const stat = statSync(absolutePath);
    if (stat.isDirectory()) {
      for (const entry of readdirSync(absolutePath).sort()) {
        walk(`${path}/${entry}`);
      }
      return;
    }
    files.push(path);
  }

  for (const path of paths) {
    walk(path);
  }

  return files;
}

function findStalePhrases(root, currentSkillCount, errors) {
  const findings = [];

  for (const path of collectMarkdownFiles(root)) {
    const text = readFileSync(resolve(root, path), "utf8");

    for (const stale of STALE_PHRASES) {
      if (stale.mode === "contains" && containsDisallowedStalePhrase(text, stale.phrase)) {
        findings.push({ path, phrase: stale.phrase, kind: "phrase" });
        fail(errors, "stale phrases", `${path} contains stale phrase: ${stale.phrase}`);
      }
    }

    if (Number.isInteger(currentSkillCount)) {
      for (const finding of findStaleSkillCountReferences(path, text, currentSkillCount)) {
        findings.push(finding);
        fail(
          errors,
          "stale phrases",
          `${path} contains stale skill-count reference: ${finding.phrase} (current: ${currentSkillCount} skills)`,
        );
      }
    }
  }

  return findings;
}

function findStaleSkillCountReferences(path, text, currentSkillCount) {
  const findings = [];
  const seen = new Set();

  for (const pattern of SKILL_COUNT_REFERENCE_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      const count = Number(match[1]);
      const key = `${match.index}:${match[0]}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      if (count !== currentSkillCount) {
        findings.push({ path, phrase: match[0], currentSkillCount, kind: "skill-count" });
      }
    }
  }

  return findings;
}

function containsDisallowedStalePhrase(text, phrase) {
  if (!text.includes(phrase)) {
    return false;
  }

  if (!phrase.includes(" -> ")) {
    return true;
  }

  // These are the current full route examples; the shorter substring is stale only when it appears outside them.
  const remainingText = ALLOWED_ROUTE_PHRASE_CONTEXTS.reduce((current, allowed) => current.replaceAll(allowed, ""), text);
  return remainingText.includes(phrase);
}

function buildPathChecks(root, manifest) {
  const paths = new Map();
  function addPath(path, role) {
    if (!path) {
      return;
    }
    if (!paths.has(path)) {
      paths.set(path, new Set());
    }
    paths.get(path).add(role);
  }

  if (manifest?.kernel) {
    addPath(manifest.kernel, "kernel");
  }
  if (manifest?.copy_paste_kernel) {
    addPath(manifest.copy_paste_kernel, "copy_paste_kernel");
  }
  for (const key of ["docs", "examples", "schemas", "adapters"]) {
    if (Array.isArray(manifest?.[key])) {
      for (const path of manifest[key]) {
        addPath(path, key);
      }
    }
  }

  return [...paths.entries()].map(([path, roles]) => ({
    path,
    roles: [...roles],
    ok: existsSync(resolve(root, path)),
  }));
}

function validateClaudeAdapterArchitecture(root, manifest, errors) {
  const checks = {
    requiredAdapterPaths: [],
    requiredCodexAdapterPaths: [],
    schemaPaths: [],
    observabilityDocs: [],
    operationAutomationSkillAbsent: true,
    operationAutomationGroupEmpty: false,
    localObservability: {
      configPresent: false,
      eventStoreLocal: false,
      reportDirLocal: false,
      sessionBoundaryFallbackEnabled: false,
      sessionBoundarySource: false,
      commandAttemptCaptureEnabled: false,
      externalPublicationDisabled: false,
      rawPromptStorageDisabled: false,
      sensitiveStorageDisabled: false,
      httpHooksDisabled: false,
      webhookHooksDisabled: false,
      commitEventsDisabled: false,
      retentionConfigured: false,
      rotationConfigured: false,
      schemaMismatchQuarantines: false,
      deduplicationKeyEventId: false,
      schemaMigrationManualReview: false,
      optOutDocumented: false,
      bashHooksUseCommandAttempt: false,
      metricsRecorderCommandAttemptSeparate: false,
      metricsRecorderRuntimeHealthSurface: false,
    },
    externalPublicationSafety: {
      noHttpHookHandlers: true,
      noWebhookHookHandlers: true,
      noExternalDestinationEnabled: true,
    },
    patternBGitHubAction: {
      present: false,
      hasIssueCommentTrigger: false,
      hasReviewCommentTrigger: false,
      hasMentionGuard: false,
      hasTrustedActorGuard: false,
      hasForkGuard: false,
      capturesPrDiff: false,
      checksOutPrHead: false,
      verifiesPrHeadSha: false,
      promptStatesPrHeadWorkspace: false,
      noAlwaysOnPullRequestTrigger: true,
      noSecretLiteral: true,
      noAutoMergeDeployRelease: true,
    },
    installerProjection: {
      installerPresent: false,
      defaultSkills: [],
      missingDefaultReviewSkills: [],
      commandTemplates: [],
      missingCommandTemplates: [],
      hasProfiles: false,
      validatesCoreState: false,
      validatesCommandClosure: false,
      validatesRoutingClosure: false,
      installsCommandAssets: false,
      resolvesSkillAssets: false,
      skipRuntimeSkipsHooks: false,
      settingsSourceOfTruth: false,
      replacesManagedHooks: false,
    },
    coreInstaller: {
      installerPresent: false,
      readsManifestSkills: false,
      writesInstallState: false,
      hasDryRun: false,
      hasMergeAgents: false,
      hasStaleReporting: false,
      hasPrune: false,
      verifiesPruneHash: false,
      prunesManagedFileOnly: false,
      avoidsCodexProjectionDefault: true,
    },
    codexInstaller: {
      installerPresent: false,
      readsManifestSkills: false,
      writesCodexInstallState: false,
      hasWorkflowProfiles: false,
      validatesSkillClosure: false,
      validatesRouterReachabilityClosure: false,
      validatesInstalledReferences: false,
      managesPromptCommandStale: false,
      projectsAgentsSkills: false,
      installsPrompts: false,
      installsCommand: false,
      hasDryRun: false,
      hasMergeAgents: false,
      hasSkipAgents: false,
      hasStaleReporting: false,
      hasPrune: false,
      verifiesPruneHash: false,
      prunesManagedFileOnly: false,
      avoidsHooksTelemetryExternal: true,
    },
    documentationConsistency: {
      mentionsLocalHooksDefault: false,
      mentionsPatternBOptional: false,
      mentionsNoRawPromptDefault: false,
      mentionsNoExternalPublicationDefault: false,
    },
    adapterGovernance: {
      supportMatrixProfiles: false,
      deploymentStates: false,
      profileLifecycleGuidance: false,
      coexistencePrecedence: false,
      ownershipApprovals: false,
      observabilityLifecycle: false,
      runtimeHealthSurface: false,
      commandAttemptSemantics: false,
      metricsGuardrails: false,
      successWithdrawalSignals: false,
    },
  };

  for (const path of REQUIRED_CLAUDE_ADAPTER_PATHS) {
    const ok = existsSync(resolve(root, path));
    checks.requiredAdapterPaths.push({ path, ok });
    if (!ok) {
      fail(errors, "claude adapter", `required adapter path is missing: ${path}`);
    }
  }

  for (const path of REQUIRED_CODEX_ADAPTER_PATHS) {
    const ok = existsSync(resolve(root, path));
    checks.requiredCodexAdapterPaths.push({ path, ok });
    if (!ok) {
      fail(errors, "codex adapter", `required Codex adapter path is missing: ${path}`);
    }
  }

  for (const path of REQUIRED_ADAPTER_RUNTIME_PATHS) {
    const ok = existsSync(resolve(root, path));
    checks.requiredCodexAdapterPaths.push({ path, ok });
    if (!ok) {
      fail(errors, "adapter runtime", `required adapter runtime path is missing: ${path}`);
    }
  }

  for (const path of REQUIRED_SCHEMA_PATHS) {
    const absolutePath = resolve(root, path);
    const ok = existsSync(absolutePath);
    let validJson = false;
    let hasSchema = false;
    if (ok) {
      try {
        const json = JSON.parse(readFileSync(absolutePath, "utf8"));
        validJson = true;
        hasSchema = typeof json.$schema === "string";
      } catch (error) {
        fail(errors, "schema paths", `${path} is not valid JSON: ${error.message}`);
      }
    }
    checks.schemaPaths.push({ path, ok, validJson, hasSchema });
    if (!ok) {
      fail(errors, "schema paths", `required schema is missing: ${path}`);
    } else if (!hasSchema) {
      fail(errors, "schema paths", `${path} is missing $schema`);
    }
  }

  for (const path of REQUIRED_OBSERVABILITY_DOCS) {
    const ok = existsSync(resolve(root, path));
    checks.observabilityDocs.push({ path, ok });
    if (!ok) {
      fail(errors, "local observability", `required observability doc/config is missing: ${path}`);
    }
  }

  checks.operationAutomationSkillAbsent =
    !existsSync(resolve(root, FORBIDDEN_OPERATION_AUTOMATION_SKILL)) &&
    !existsSync(resolve(root, FORBIDDEN_OPERATION_AUTOMATION_SKILL_UNDERSCORE));
  if (!checks.operationAutomationSkillAbsent) {
    fail(errors, "operation automation", "operation automation must remain an external layer; do not add skills/operation-automation/SKILL.md");
  }
  checks.operationAutomationGroupEmpty = Array.isArray(manifest?.skill_groups?.operation_automation) && manifest.skill_groups.operation_automation.length === 0;
  if (!checks.operationAutomationGroupEmpty) {
    fail(errors, "operation automation", "manifest.json.skill_groups.operation_automation must remain an empty external layer");
  }

  validateObservabilityConfig(root, checks, errors);
  validateHookSafety(root, checks, errors);
  validateMetricsRuntime(root, checks, errors);
  validateCoreInstaller(root, checks, errors);
  validateCodexInstaller(root, checks, errors);
  validateInstallerProjection(root, checks, errors);
  validatePatternBWorkflow(root, checks, errors);
  validateAdapterDocumentation(root, checks, errors);
  validateAdapterGovernance(root, checks, errors);

  return checks;
}

function validateObservabilityConfig(root, checks, errors) {
  const absolutePath = resolve(root, OBSERVABILITY_CONFIG_PATH);
  if (!existsSync(absolutePath)) {
    return;
  }
  checks.localObservability.configPresent = true;
  const text = readFileSync(absolutePath, "utf8");
  const config = parseSimpleYaml(text);
  const eventStore = readObjectPath(config, "storage.event_store");
  const reportDir = readObjectPath(config, "storage.report_dir");
  checks.localObservability.eventStoreLocal = typeof eventStore === "string" && (eventStore.startsWith("docs/ai/") || eventStore.startsWith("ask-runtime/")) && !/^https?:\/\//i.test(eventStore);
  checks.localObservability.reportDirLocal = typeof reportDir === "string" && reportDir.startsWith("docs/ai/") && !/^https?:\/\//i.test(reportDir);
  checks.localObservability.sessionBoundaryFallbackEnabled = readObjectPath(config, "capture.allow_session_id_task_boundary") === true;
  checks.localObservability.sessionBoundarySource = readObjectPath(config, "capture.task_boundary_source") === "session_id";
  checks.localObservability.commandAttemptCaptureEnabled = readObjectPath(config, "capture.record_command_attempts") === true;
  checks.localObservability.externalPublicationDisabled = readObjectPath(config, "external_publication.enabled") === false;
  checks.localObservability.rawPromptStorageDisabled = readObjectPath(config, "privacy.raw_prompt_storage") === false;
  checks.localObservability.sensitiveStorageDisabled =
    readObjectPath(config, "privacy.secrets_storage") === false &&
    readObjectPath(config, "privacy.customer_data_storage") === false &&
    readObjectPath(config, "privacy.personal_data_storage") === false;
  checks.localObservability.httpHooksDisabled = readObjectPath(config, "safety.http_hooks_enabled") === false;
  checks.localObservability.webhookHooksDisabled = readObjectPath(config, "safety.webhook_hooks_enabled") === false;
  checks.localObservability.commitEventsDisabled = readObjectPath(config, "lifecycle.commit_events_to_git") === false;
  checks.localObservability.lifecyclePolicyOnly = ["policy_only", "runtime_deduplication_plus_policy"].includes(readObjectPath(config, "lifecycle.enforcement"));
  checks.localObservability.retentionConfigured = Number(readObjectPath(config, "lifecycle.retention_days")) > 0 && Number(readObjectPath(config, "lifecycle.report_retention_days")) > 0;
  checks.localObservability.rotationConfigured = Number(readObjectPath(config, "lifecycle.rotate_when_bytes")) > 0;
  checks.localObservability.schemaMismatchQuarantines = readObjectPath(config, "lifecycle.schema_mismatch_action") === "quarantine" && typeof readObjectPath(config, "lifecycle.quarantine_dir") === "string";
  checks.localObservability.deduplicationKeyEventId = readObjectPath(config, "lifecycle.deduplication_key") === "event_id";
  checks.localObservability.schemaMigrationManualReview = readObjectPath(config, "lifecycle.schema_migration") === "manual_review_required";
  checks.localObservability.optOutDocumented = typeof readObjectPath(config, "lifecycle.opt_out") === "string" && readObjectPath(config, "lifecycle.opt_out").includes("detach");

  for (const [field, ok] of Object.entries(checks.localObservability)) {
    if (field === "configPresent" || field === "bashHooksUseCommandAttempt" || field === "metricsRecorderCommandAttemptSeparate" || field === "metricsRecorderRuntimeHealthSurface") {
      continue;
    }
    if (!ok) {
      fail(errors, "local observability", `${OBSERVABILITY_CONFIG_PATH} failed local-first safety check: ${field}`);
    }
  }
}

function parseSimpleYaml(text) {
  const result = {};
  const stack = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+#.*$/, "");
    if (!line.trim()) {
      continue;
    }
    const match = line.match(/^(\s*)([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!match) {
      continue;
    }
    const level = Math.floor(match[1].length / 2);
    const key = match[2];
    const value = match[3];
    stack.length = level;
    if (value === "") {
      stack[level] = key;
      assignObjectPath(result, [...stack.slice(0, level), key], {});
      continue;
    }
    assignObjectPath(result, [...stack.slice(0, level), key], parseYamlScalar(value));
  }
  return result;
}

function parseYamlScalar(value) {
  const trimmed = value.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed === "null") return null;
  if (/^-?\d+$/.test(trimmed)) return Number(trimmed);
  return trimmed.replace(/^["']|["']$/g, "");
}

function assignObjectPath(object, pathParts, value) {
  let cursor = object;
  for (const part of pathParts.slice(0, -1)) {
    if (!cursor[part] || typeof cursor[part] !== "object") {
      cursor[part] = {};
    }
    cursor = cursor[part];
  }
  cursor[pathParts.at(-1)] = value;
}

function readObjectPath(object, dottedPath) {
  return dottedPath.split(".").reduce((cursor, part) => (cursor && Object.hasOwn(cursor, part) ? cursor[part] : undefined), object);
}

function validateHookSafety(root, checks, errors) {
  const hookPaths = [
    "adapters/claude-code/project/.claude/hooks/hooks.json",
    "adapters/claude-code/plugin/hooks/hooks.json",
  ];
  for (const path of hookPaths) {
    const absolutePath = resolve(root, path);
    if (!existsSync(absolutePath)) {
      continue;
    }
    let hookConfig;
    try {
      hookConfig = JSON.parse(readFileSync(absolutePath, "utf8"));
    } catch (error) {
      fail(errors, "external publication safety", `${path} is not valid JSON: ${error.message}`);
      continue;
    }
    const serialized = JSON.stringify(hookConfig);
    if (/"type"\s*:\s*"http"/i.test(serialized)) {
      checks.externalPublicationSafety.noHttpHookHandlers = false;
      fail(errors, "external publication safety", `${path} enables an HTTP hook by default`);
    }
    if (/webhook/i.test(serialized)) {
      checks.externalPublicationSafety.noWebhookHookHandlers = false;
      fail(errors, "external publication safety", `${path} contains a webhook hook by default`);
    }
    if (/https?:\/\//i.test(serialized)) {
      checks.externalPublicationSafety.noExternalDestinationEnabled = false;
      fail(errors, "external publication safety", `${path} contains an enabled external destination`);
    }
    const bashHookCommands = hookCommandsForMatcher(hookConfig, "Bash");
    if (bashHookCommands.length > 0) {
      const ok = bashHookCommands.every((command) => command.includes("--event-kind command_attempt")) && bashHookCommands.every((command) => !command.includes("--event-kind verification_attempt"));
      checks.localObservability.bashHooksUseCommandAttempt = checks.localObservability.bashHooksUseCommandAttempt || ok;
      if (!ok) {
        fail(errors, "local observability", `${path} Bash hooks must use command_attempt instead of verification_attempt`);
      }
    }
  }
  if (!checks.localObservability.bashHooksUseCommandAttempt) {
    fail(errors, "local observability", "Claude Bash hooks must record command_attempt events by default");
  }
}

function hookCommandsForMatcher(hookConfig, matcher) {
  const commands = [];
  const groups = hookConfig?.hooks?.PostToolUse;
  if (!Array.isArray(groups)) {
    return commands;
  }
  for (const group of groups) {
    if (group?.matcher !== matcher || !Array.isArray(group.hooks)) {
      continue;
    }
    for (const hook of group.hooks) {
      if (hook?.type === "command" && typeof hook.command === "string") {
        commands.push(hook.command);
      }
    }
  }
  return commands;
}

function validateMetricsRuntime(root, checks, errors) {
  const recorderPath = resolve(root, "scripts/ai-metrics-record.mjs");
  const schemaPath = resolve(root, "schemas/metrics-event.schema.json");
  if (existsSync(recorderPath)) {
    const text = readFileSync(recorderPath, "utf8");
    checks.localObservability.metricsRecorderCommandAttemptSeparate =
      text.includes("command_attempt_metrics") &&
      text.includes("classified_as_verification") &&
      text.includes("verification_metrics.commands_run");
    checks.localObservability.metricsRecorderRuntimeHealthSurface =
      text.includes("ask-runtime/runtime-health.jsonl") &&
      text.includes("non_blocking_metrics_record_failure") &&
      text.includes("full_error_message_stored");
  }
  if (existsSync(schemaPath)) {
    const text = readFileSync(schemaPath, "utf8");
    checks.localObservability.metricsRecorderCommandAttemptSeparate =
      checks.localObservability.metricsRecorderCommandAttemptSeparate &&
      text.includes("\"command_attempt_metrics\"") &&
      text.includes("\"classified_as_verification\"");
  }
  if (!checks.localObservability.metricsRecorderCommandAttemptSeparate) {
    fail(errors, "local observability", "metrics recorder/schema must separate command_attempt from verification_attempt");
  }
  if (!checks.localObservability.metricsRecorderRuntimeHealthSurface) {
    fail(errors, "local observability", "metrics recorder must write sanitized runtime-health entries for non-blocking failures");
  }
}

function validateCoreInstaller(root, checks, errors) {
  const absolutePath = resolve(root, CORE_KERNEL_INSTALLER_PATH);
  checks.coreInstaller.installerPresent = existsSync(absolutePath);
  if (!checks.coreInstaller.installerPresent) {
    fail(errors, "core kernel installer", `required installer is missing: ${CORE_KERNEL_INSTALLER_PATH}`);
    return;
  }

  const text = readFileSync(absolutePath, "utf8");
  const lifecycleText = readFileSync(resolve(root, "scripts/installer-lifecycle.mjs"), "utf8");
  const combinedText = `${text}\n${lifecycleText}`;
  checks.coreInstaller.readsManifestSkills = /manifest\.skills/.test(text);
  checks.coreInstaller.writesInstallState = text.includes(".agent-spectrum-kernel/install-state.json") && text.includes("managed_files");
  checks.coreInstaller.hasDryRun = text.includes("--dry-run") && /dryRun/.test(text);
  checks.coreInstaller.hasMergeAgents = text.includes("--merge-agents") && text.includes("agent-spectrum-kernel:start") && text.includes("agent-spectrum-kernel:end");
  checks.coreInstaller.hasStaleReporting = text.includes("stale managed projection");
  checks.coreInstaller.hasPrune = text.includes("--prune") && /prune/.test(text);
  checks.coreInstaller.verifiesPruneHash = combinedText.includes("modified managed file; refusing to prune") && /currentHash\s*!==\s*record\.sha256/.test(combinedText);
  checks.coreInstaller.prunesManagedFileOnly = combinedText.includes("unlinkSync") && !combinedText.includes("rmSync(");
  checks.coreInstaller.avoidsCodexProjectionDefault = !/\.agents\/skills/.test(text);
  checks.coreInstaller.alwaysOwnsImmutableAssets = text.includes("CORE_OWNED_IMMUTABLE_ASSETS") && text.includes("coreImmutableAssetKind");

  for (const [field, ok] of Object.entries(checks.coreInstaller)) {
    if (!ok) {
      fail(errors, "core kernel installer", `${CORE_KERNEL_INSTALLER_PATH} failed core installer check: ${field}`);
    }
  }
}

function validateCodexInstaller(root, checks, errors) {
  const absolutePath = resolve(root, CODEX_ADAPTER_INSTALLER_PATH);
  checks.codexInstaller.installerPresent = existsSync(absolutePath);
  if (!checks.codexInstaller.installerPresent) {
    fail(errors, "codex adapter installer", `required installer is missing: ${CODEX_ADAPTER_INSTALLER_PATH}`);
    return;
  }

  const text = readFileSync(absolutePath, "utf8");
  const lifecycleText = readFileSync(resolve(root, "scripts/installer-lifecycle.mjs"), "utf8");
  const runtimeInventoryText = readFileSync(resolve(root, "scripts/adapter-runtime-inventory.mjs"), "utf8");
  const combinedText = `${text}\n${lifecycleText}\n${runtimeInventoryText}`;
  checks.codexInstaller.readsManifestSkills = /manifest\.skills/.test(text);
  checks.codexInstaller.writesCodexInstallState = text.includes(".agent-spectrum-kernel/codex-install-state.json") && text.includes("managed_files");
  checks.codexInstaller.hasWorkflowProfiles = text.includes("CODEX_PROFILES") && text.includes("DEFAULT_PROFILE") && text.includes("--profile");
  checks.codexInstaller.validatesSkillClosure = text.includes("SKILL_RELATIONSHIPS") && text.includes("validateSkillClosure") && text.includes("required_skills");
  checks.codexInstaller.validatesRouterReachabilityClosure =
    text.includes("PROFILE_ROUTING_FIXTURES") &&
    text.includes("routingFixturesForProfile") &&
    text.includes("router_reachable_skills") &&
    text.includes("routing_fixtures");
  checks.codexInstaller.validatesInstalledReferences = text.includes("validateManagedReferences") && text.includes("source-repository-only Codex prompt path");
  checks.codexInstaller.managesPromptCommandStale =
    text.includes("retained_stale_prompts") &&
    text.includes("retained_stale_commands") &&
    text.includes("stale_codex_prompt") &&
    text.includes("stale_codex_command");
  checks.codexInstaller.projectsAgentsSkills = text.includes(".agents/skills") && text.includes("codex_skill");
  checks.codexInstaller.installsPrompts = text.includes(".agents/prompts") && text.includes("PROMPT_TEMPLATES");
  checks.codexInstaller.installsCommand = text.includes(".agents/commands") && text.includes("COMMAND_TEMPLATES");
  checks.codexInstaller.installsRuntimeRunner = text.includes("CODEX_RUNTIME_SCRIPTS") && text.includes("codex_runtime") && combinedText.includes("codex-exec-runner.mjs");
  checks.codexInstaller.projectsLifecycleContract = text.includes("docs/lifecycle-artifact-contract.md") && text.includes("requiredAssetsForPrompts");
  checks.codexInstaller.resolvesSkillOnlyAssets = text.includes("requiredAssetsForSkills") && text.includes("CORE_OWNED_IMMUTABLE_ASSETS");
  checks.codexInstaller.preservesCoreAssets = text.includes("CORE_PRESERVE_PATHS") && text.includes("coreImmutableAssetKind") && text.includes("scripts/json-schema-validation.mjs");
  checks.codexInstaller.requiresWorkPackageCompiler = /"spec-driven-development"\s*:\s*\{[\s\S]{0,200}requires:\s*\[[^\]]*"work-package-compiler"/.test(text);
  checks.codexInstaller.hasDryRun = text.includes("--dry-run") && /dryRun/.test(text);
  checks.codexInstaller.hasMergeAgents = text.includes("--merge-agents") && text.includes("agent-spectrum-kernel:start") && text.includes("agent-spectrum-kernel:end");
  checks.codexInstaller.hasSkipAgents = text.includes("--skip-agents") && /skipAgents/.test(text);
  checks.codexInstaller.hasStaleReporting = text.includes("stale Codex managed projection");
  checks.codexInstaller.hasPrune = text.includes("--prune") && /prune/.test(text);
  checks.codexInstaller.verifiesPruneHash = combinedText.includes("modified managed file; refusing to prune") && /currentHash\s*!==\s*record\.sha256/.test(combinedText);
  checks.codexInstaller.prunesManagedFileOnly = combinedText.includes("unlinkSync") && !combinedText.includes("rmSync(");
  const codexInstallerExecutableText = text
    .replace(/release-readiness-gate/g, "")
    .replace(/- Do not chain this template to publish, deploy, release, send notifications, or mutate production state without .+? and explicit approval\./g, "")
    .replace(/no hooks, telemetry, secrets, deploys, external publication, or Git commands\./gi, "")
    .replace(/no hooks, telemetry, secrets, deploys, external publication/gi, "");
  checks.codexInstaller.avoidsHooksTelemetryExternal =
    !/\.claude|hooks\.json|webhook|https?:\/\/|telemetry|deploy|publish|release/i.test(codexInstallerExecutableText);

  for (const [field, ok] of Object.entries(checks.codexInstaller)) {
    if (!ok) {
      fail(errors, "codex adapter installer", `${CODEX_ADAPTER_INSTALLER_PATH} failed Codex installer check: ${field}`);
    }
  }
}

function validateInstallerProjection(root, checks, errors) {
  const absolutePath = resolve(root, CLAUDE_ADAPTER_INSTALLER_PATH);
  checks.installerProjection.installerPresent = existsSync(absolutePath);
  if (!checks.installerProjection.installerPresent) {
    fail(errors, "claude adapter installer", `required installer is missing: ${CLAUDE_ADAPTER_INSTALLER_PATH}`);
    return;
  }

  const text = readFileSync(absolutePath, "utf8");
  const defaultSkills = extractStringArrayConstant(text, "DEFAULT_SKILLS");
  const commandTemplates = extractStringArrayConstant(text, "COMMAND_TEMPLATES");
  checks.installerProjection.defaultSkills = defaultSkills;
  checks.installerProjection.commandTemplates = commandTemplates;
  checks.installerProjection.missingDefaultReviewSkills = REQUIRED_DEFAULT_REVIEW_SKILLS.filter((skill) => !defaultSkills.includes(skill));
  checks.installerProjection.missingCommandTemplates = REQUIRED_COMMAND_TEMPLATES.filter((command) => !commandTemplates.includes(command));
  checks.installerProjection.hasProfiles = text.includes("CLAUDE_PROFILES") && text.includes("DEFAULT_PROFILE") && text.includes("--profile");
  checks.installerProjection.validatesCoreState = text.includes(".agent-spectrum-kernel/install-state.json") && text.includes("validateCoreInstalled");
  checks.installerProjection.validatesCommandClosure = text.includes("COMMAND_METADATA") && text.includes("Selected Claude commands are not closed over installed skills");
  checks.installerProjection.validatesRoutingClosure =
    text.includes("PROFILE_ROUTING_FIXTURES") &&
    text.includes("routingFixturesForProfile") &&
    text.includes("computeRequiredClosure") &&
    ["unfamiliar_repository", "unclear_scope", "boundary_decision", "bug_investigation", "review"].every((fixtureId) => text.includes(fixtureId));
  checks.installerProjection.installsCommandAssets = text.includes("requiredAssets") && text.includes("installAssets");
  checks.installerProjection.projectsLifecycleContract = text.includes("docs/lifecycle-artifact-contract.md") && text.includes("CORE_OWNED_IMMUTABLE_ASSETS");
  checks.installerProjection.resolvesSkillAssets = text.includes("requiredAssetsForSkills") && text.includes("CORE_OWNED_IMMUTABLE_ASSETS");
  checks.installerProjection.preservesCoreAssets = text.includes("CORE_PRESERVE_PATHS") && text.includes("coreImmutableAssetKind") && text.includes("scripts/json-schema-validation.mjs");
  checks.installerProjection.requiresWorkPackageCompiler = /"spec-driven-development"\s*:\s*\{[\s\S]{0,200}requires:\s*\[[^\]]*"work-package-compiler"/.test(text);
  checks.installerProjection.skipRuntimeSkipsHooks = text.includes("args.skipHooks || args.skipRuntime") && text.includes("removeManagedHooks");
  checks.installerProjection.settingsSourceOfTruth =
    text.includes("\"settings.json\"") &&
    !text.includes("copyDirectoryFiles(\n    resolve(REPO_ROOT, \"adapters/claude-code/project/.claude/hooks\")");
  checks.installerProjection.replacesManagedHooks = text.includes("removeAdapterOwnedHooks") && text.includes("agent-spectrum-kernel:claude-adapter-hook");

  for (const skill of checks.installerProjection.missingDefaultReviewSkills) {
    fail(errors, "claude adapter installer", `${CLAUDE_ADAPTER_INSTALLER_PATH} DEFAULT_SKILLS is missing required review skill: ${skill}`);
  }
  for (const command of checks.installerProjection.missingCommandTemplates) {
    fail(errors, "claude adapter installer", `${CLAUDE_ADAPTER_INSTALLER_PATH} COMMAND_TEMPLATES is missing required command template: ${command}`);
  }
  for (const field of [
    "hasProfiles",
    "validatesCoreState",
    "validatesCommandClosure",
    "validatesRoutingClosure",
    "installsCommandAssets",
    "resolvesSkillAssets",
    "projectsLifecycleContract",
    "preservesCoreAssets",
    "requiresWorkPackageCompiler",
    "skipRuntimeSkipsHooks",
    "settingsSourceOfTruth",
    "replacesManagedHooks",
  ]) {
    if (!checks.installerProjection[field]) {
      fail(errors, "claude adapter installer", `${CLAUDE_ADAPTER_INSTALLER_PATH} failed Claude installer check: ${field}`);
    }
  }
}

function extractStringArrayConstant(text, constantName) {
  const match = text.match(new RegExp(`const\\s+${constantName}\\s*=\\s*\\[([\\s\\S]*?)\\];`));
  if (!match) {
    return [];
  }
  return [...match[1].matchAll(/"([^"]+)"/g)].map((entry) => entry[1]);
}

function validatePatternBWorkflow(root, checks, errors) {
  const absolutePath = resolve(root, PATTERN_B_WORKFLOW_PATH);
  if (!existsSync(absolutePath)) {
    return;
  }
  checks.patternBGitHubAction.present = true;
  const text = readFileSync(absolutePath, "utf8");
  checks.patternBGitHubAction.hasIssueCommentTrigger = /^\s+issue_comment:/m.test(text);
  checks.patternBGitHubAction.hasReviewCommentTrigger = /^\s+pull_request_review_comment:/m.test(text);
  checks.patternBGitHubAction.hasMentionGuard = text.includes("@claude review") && /contains\([^)]*github\.event\.comment\.body[^)]*'@claude review'[^)]*\)/.test(text);
  checks.patternBGitHubAction.hasTrustedActorGuard =
    /author_association/.test(text) &&
    /\bOWNER\b/.test(text) &&
    /\bMEMBER\b/.test(text) &&
    /\bCOLLABORATOR\b/.test(text);
  checks.patternBGitHubAction.hasForkGuard =
    /allow_fork/i.test(text) &&
    /Fork PR review is blocked by default/.test(text) &&
    /workflow_dispatch/.test(text);
  checks.patternBGitHubAction.capturesPrDiff = /\bgh pr view\b/.test(text) && /\bgh pr diff\b/.test(text) && text.includes(".claude/pr.diff");
  checks.patternBGitHubAction.checksOutPrHead = /\bgh pr checkout\b[\s\S]{0,120}--detach/.test(text);
  checks.patternBGitHubAction.verifiesPrHeadSha = text.includes(".claude/pr-head-sha.txt") && /headRefOid/.test(text) && /git rev-parse HEAD/.test(text);
  checks.patternBGitHubAction.promptStatesPrHeadWorkspace = /PR head workspace/.test(text) && /insufficient evidence/.test(text);
  checks.patternBGitHubAction.noAlwaysOnPullRequestTrigger = !/^\s+pull_request:\s*$/m.test(text);
  checks.patternBGitHubAction.noSecretLiteral = !/(sk-ant-|ANTHROPIC_API_KEY\s*:\s*["'][^$])/i.test(text);
  checks.patternBGitHubAction.noAutoMergeDeployRelease = !/\b(auto-?merge|deploy|release|publish)\b/i.test(text.replace(/Do not deploy, merge, release, publish/gi, ""));

  for (const [field, ok] of Object.entries(checks.patternBGitHubAction)) {
    if (field === "present") continue;
    if (!ok) {
      fail(errors, "pattern b github action", `${PATTERN_B_WORKFLOW_PATH} failed Pattern B check: ${field}`);
    }
  }

  const claudeActionReferences = collectFiles(root, [".github", "adapters", "docs", "examples"])
    .filter((path) => existsSync(resolve(root, path)) && statSync(resolve(root, path)).isFile())
    .filter((path) => readFileSync(resolve(root, path), "utf8").includes("anthropics/claude-code-action"));
  for (const path of claudeActionReferences) {
    if (!path.startsWith("adapters/claude-code/github-actions/") && path !== "docs/claude-github-review-setup.md") {
      fail(errors, "pattern b github action", `Claude Code Action workflow reference must live under adapter docs/templates, found: ${path}`);
    }
  }
}

function validateAdapterDocumentation(root, checks, errors) {
  const docsText = REQUIRED_OBSERVABILITY_DOCS
    .filter((path) => existsSync(resolve(root, path)))
    .map((path) => readFileSync(resolve(root, path), "utf8"))
    .join("\n");
  const adoptionText = [
    "README.md",
    "docs/quickstart-ja.md",
    "docs/usage-ja.md",
    "docs/prompt-recipes-ja.md",
    "docs/skill-matrix.md",
    "docs/routing-model.md",
  ]
    .filter((path) => existsSync(resolve(root, path)))
    .map((path) => readFileSync(resolve(root, path), "utf8"))
    .join("\n");

  const combinedDocsText = `${docsText}\n${adoptionText}`;
  checks.documentationConsistency.mentionsLocalHooksDefault = /local hooks?.*(default|primary|推奨|既定)|default.*local hooks?/is.test(combinedDocsText);
  checks.documentationConsistency.mentionsPatternBOptional = /Pattern B[\s\S]{0,120}(optional|任意)|optional[\s\S]{0,120}Pattern B/is.test(combinedDocsText);
  checks.documentationConsistency.mentionsNoRawPromptDefault = /raw prompt[\s\S]{0,120}(default|off|既定|保存しません|omitted)/is.test(`${docsText}\n${adoptionText}`);
  checks.documentationConsistency.mentionsNoExternalPublicationDefault = /external publication[\s\S]{0,120}(default|off|disabled|既定|外部公開)|外部公開[\s\S]{0,120}(既定off|既定で.*しません)/is.test(`${docsText}\n${adoptionText}`);

  for (const [field, ok] of Object.entries(checks.documentationConsistency)) {
    if (!ok) {
      fail(errors, "documentation consistency", `Claude adapter docs failed consistency check: ${field}`);
    }
  }
}

function validateAdapterGovernance(root, checks, errors) {
  const absolutePath = resolve(root, ADAPTER_DEPLOYMENT_GOVERNANCE_PATH);
  if (!existsSync(absolutePath)) {
    return;
  }
  const text = readFileSync(absolutePath, "utf8");
  checks.adapterGovernance.supportMatrixProfiles =
    /Local minimal/.test(text) &&
    /Local observed/.test(text) &&
    /Shared PR review/.test(text) &&
    /Plugin distribution/.test(text) &&
    /Codex projection/.test(text);
  checks.adapterGovernance.deploymentStates =
    /\bInstalled\b/.test(text) &&
    /\bActivated\b/.test(text) &&
    /\bOperational\b/.test(text) &&
    /File copy alone/.test(text);
  checks.adapterGovernance.profileLifecycleGuidance =
    /Install/.test(text) &&
    /Validate/.test(text) &&
    /Update/.test(text) &&
    /Detach/.test(text) &&
    /Unsupported combinations/.test(text);
  checks.adapterGovernance.coexistencePrecedence =
    /Coexistence And Precedence/.test(text) &&
    /CLAUDE_PLUGIN_ROOT/.test(text) &&
    /\.claude\/settings\.json/.test(text);
  checks.adapterGovernance.ownershipApprovals =
    /Ownership And Approvals/.test(text) &&
    /GitHub Actions/.test(text) &&
    /approval/.test(text);
  checks.adapterGovernance.observabilityLifecycle =
    /commit_events_to_git/.test(text) &&
    /schema_mismatch_action/.test(text) &&
    /deduplication_key/.test(text) &&
    /schema_migration/.test(text) &&
    /retention_days/.test(text);
  checks.adapterGovernance.runtimeHealthSurface =
    /\.agent-spectrum-kernel\/runtime-health\.jsonl/.test(text) &&
    /ask-doctor/.test(text) &&
    /full error messages/.test(text);
  checks.adapterGovernance.commandAttemptSemantics =
    /command_attempt/.test(text) &&
    /verification_attempt/.test(text) &&
    /generic Bash hook must not classify every command as verification/.test(text);
  checks.adapterGovernance.metricsGuardrails =
    /HR/.test(text) &&
    /compensation/.test(text) &&
    /promotion/.test(text) &&
    /individual productivity rankings/.test(text) &&
    /personal identifiers/.test(text);
  checks.adapterGovernance.successWithdrawalSignals =
    /re-review count/.test(text) &&
    /missed blocker rate/.test(text) &&
    /false positive rate/.test(text) &&
    /senior correction effort/.test(text) &&
    /token\/time cost/.test(text) &&
    /unsupported-causality/.test(text) &&
    /Reduce, redesign, or remove/.test(text);

  for (const [field, ok] of Object.entries(checks.adapterGovernance)) {
    if (!ok) {
      fail(errors, "adapter deployment governance", `${ADAPTER_DEPLOYMENT_GOVERNANCE_PATH} failed governance check: ${field}`);
    }
  }
}

function collectSharedCasFiles(storeRoot, label) {
  const files = [];
  const visit = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((left, right) => left.name.localeCompare(right.name))) {
      const path = resolve(directory, entry.name);
      const relativePath = relative(storeRoot, path).split(sep).join("/");
      if (entry.isSymbolicLink()) throw new Error(`${label} store contains a symlink: ${relativePath}`);
      if (entry.isDirectory()) {
        if (!["objects", "objects/sha256"].includes(relativePath)
          && !/^objects\/sha256\/[a-f0-9]{2}$/u.test(relativePath)) {
          throw new Error(`${label} store contains a directory outside the shared objects/sha256 layout: ${relativePath}`);
        }
        visit(path);
      }
      else if (entry.isFile()) files.push(relativePath);
      else throw new Error(`${label} store contains an unsupported entry: ${relativePath}`);
    }
  };
  visit(storeRoot);
  return files;
}

function validateAssetRegistryFixture(root, errors) {
  for (const path of REQUIRED_ASSET_REGISTRY_PATHS) {
    if (!existsSync(resolve(root, path))) fail(errors, "Asset Registry", `required Asset Registry path is missing: ${path}`);
  }

  const referencePath = resolve(root, ASSET_REGISTRY_REFERENCE_PATH);
  const storeRoot = resolve(root, ASSET_REGISTRY_STORE_PATH);
  if (!existsSync(referencePath) || !existsSync(storeRoot)) return { valid: false, assetCount: 0 };

  try {
    const reference = readJsonFileStrict(referencePath, "Asset Registry sample reference");
    const verified = verifyAssetRegistry({
      storeRoot,
      snapshotDigest: reference.snapshot_digest,
    });
    const listed = listAssets({
      storeRoot,
      snapshotDigest: reference.snapshot_digest,
    });
    const exported = exportAssetRegistryReference({
      storeRoot,
      snapshotDigest: reference.snapshot_digest,
    });

    if (stableCanonicalJson(exported) !== stableCanonicalJson(reference)) {
      throw new Error("checked-in reference does not match the exact deterministic registry export");
    }
    if (verified.assets.length !== EXPECTED_SAMPLE_ASSETS.size || listed.length !== EXPECTED_SAMPLE_ASSETS.size) {
      throw new Error(`expected exactly ${EXPECTED_SAMPLE_ASSETS.size} registered sample Assets`);
    }

    const listedIds = listed.map((asset) => asset.stable_id);
    if (stableCanonicalJson(listedIds) !== stableCanonicalJson([...EXPECTED_SAMPLE_ASSETS.keys()].sort())) {
      throw new Error("sample Asset stable IDs or deterministic list ordering do not match the closed reference set");
    }
    for (const asset of verified.assets) {
      if (EXPECTED_SAMPLE_ASSETS.get(asset.stable_id) !== asset.asset_type) {
        throw new Error(`sample Asset type mismatch for ${asset.stable_id}`);
      }
      if (asset.state !== "candidate") throw new Error(`sample Asset ${asset.stable_id} must remain candidate-only`);
    }
    if (listed.some((asset) => asset.state !== "candidate")) throw new Error("listed sample Assets must remain candidate-only");

    const prompt = verified.assets.find((asset) => asset.asset_type === "prompt");
    if (prompt?.record?.type_extension?.kind !== "prompt_template"
      || prompt.record.type_extension.rendered_runtime_content !== false) {
      throw new Error("sample Prompt must remain an unrendered prompt_template Asset");
    }
    const evaluator = verified.assets.find((asset) => asset.asset_type === "evaluator_reference");
    if (evaluator?.record?.type_extension?.kind !== "public_evaluator_reference"
      || evaluator.record.type_extension.entrypoint !== "benchmarks/fixtures/checkpoint-b2/mn-build-option-update/evaluator-reference.json"
      || evaluator.record.type_extension.private_evaluator_content_included !== false) {
      throw new Error("sample evaluator-reference must remain public-only without private evaluator content");
    }

    const snapshot = readContentAddressedJson({
      storeRoot,
      digest: reference.snapshot_digest,
    }).value;
    if (snapshot.lifecycle_authority_context_digest !== null) {
      throw new Error("candidate-only sample must not bind a lifecycle authority context");
    }

    const objects = listContentAddressedJson({ storeRoot });
    if (objects.some(({ value }) => value?.object_kind === "asset_lifecycle_authority_context")) {
      throw new Error("candidate-only sample store must not contain lifecycle authority contexts");
    }
    const canonicalStoreRoot = realpathSync(storeRoot);
    const actualStoreFiles = collectSharedCasFiles(canonicalStoreRoot, "Asset Registry sample");
    const canonicalStoreFiles = objects
      .map(({ path }) => relative(canonicalStoreRoot, path).split(sep).join("/"))
      .sort();
    if (stableCanonicalJson(actualStoreFiles) !== stableCanonicalJson(canonicalStoreFiles)) {
      throw new Error("sample store must contain exactly the shared objects/sha256 CAS object set");
    }
    if (actualStoreFiles.some((path) => !/^objects\/sha256\/[a-f0-9]{2}\/[a-f0-9]{62}\.json$/u.test(path))) {
      throw new Error("sample store contains an object outside the shared objects/sha256 layout");
    }

    return {
      valid: true,
      assetCount: verified.assets.length,
      snapshotDigest: verified.snapshot_digest,
      assetTypes: [...new Set(verified.assets.map((asset) => asset.asset_type))].sort(),
    };
  } catch (error) {
    fail(errors, "Asset Registry", `checked-in sample verification failed: ${error.message}`);
    return { valid: false, assetCount: 0 };
  }
}

function assertPortablePortfolioReference(value, path = "reference") {
  if (typeof value === "string") {
    if (isAbsolute(value)) throw new Error(`${path} contains an absolute path`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => assertPortablePortfolioReference(entry, `${path}[${index}]`));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, entry] of Object.entries(value)) {
      if (/(?:^|_)latest(?:_|$)/iu.test(key) && entry !== false) {
        throw new Error(`${path}.${key} must explicitly deny mutable latest use`);
      }
      assertPortablePortfolioReference(entry, `${path}.${key}`);
    }
  }
}

function assertExactPortfolioReferenceKeys(value, expectedKeys, label) {
  const actual = Object.keys(value ?? {}).sort();
  const expected = [...expectedKeys].sort();
  if (stableCanonicalJson(actual) !== stableCanonicalJson(expected)) {
    throw new Error(`${label} uses an unknown or missing field`);
  }
}

function addPortfolioLockReachability({ storeRoot, lockDigest, reachable }) {
  let cursorDigest = lockDigest;
  const visited = new Set();
  while (cursorDigest !== null) {
    if (visited.has(cursorDigest)) throw new Error("Portfolio sample lock predecessor cycle detected");
    visited.add(cursorDigest);
    reachable.add(cursorDigest);
    const lock = readContentAddressedJson({ storeRoot, digest: cursorDigest }).value;
    if (lock.authority_context_digest !== null) reachable.add(lock.authority_context_digest);
    for (const entry of lock.entries) reachable.add(entry.manifest_digest);
    cursorDigest = lock.predecessor?.lock_digest ?? null;
  }
}

function addAssetRegistryReachability({ storeRoot, snapshotDigest, reachable }) {
  let cursorDigest = snapshotDigest;
  const visited = new Set();
  while (cursorDigest !== null) {
    if (visited.has(cursorDigest)) throw new Error("Portfolio sample Registry predecessor cycle detected");
    visited.add(cursorDigest);
    reachable.add(cursorDigest);
    const snapshot = readContentAddressedJson({ storeRoot, digest: cursorDigest }).value;
    for (const entry of snapshot.entries) {
      reachable.add(entry.record_digest);
      reachable.add(entry.content_digest);
    }
    if (snapshot.lifecycle_authority_context_digest !== null) reachable.add(snapshot.lifecycle_authority_context_digest);
    cursorDigest = snapshot.predecessor?.snapshot_digest ?? null;
  }
}

function validatePortfolioManagerFixture(root, errors) {
  for (const path of REQUIRED_PORTFOLIO_MANAGER_PATHS) {
    if (!existsSync(resolve(root, path))) fail(errors, "Portfolio Manager", `required Portfolio Manager path is missing: ${path}`);
  }

  const referencePath = resolve(root, PORTFOLIO_MANAGER_REFERENCE_PATH);
  const storeRoot = resolve(root, PORTFOLIO_MANAGER_STORE_PATH);
  if (!existsSync(referencePath) || !existsSync(storeRoot)) return { valid: false, objectCount: 0 };

  try {
    const reference = readJsonFileStrict(referencePath, "Portfolio Manager sample reference");
    if (reference.schema_version !== "1.0.0" || reference.program !== "ask_portfolio_manager_samples") {
      throw new Error("sample reference program/schema identity mismatch");
    }
    assertExactPortfolioReferenceKeys(reference, [
      "schema_version",
      "program",
      "source_revision",
      "registry_snapshot_digest",
      "kernel_only",
      "adaptive_ask",
      "frozen_benchmark_results_mutated",
    ], "Portfolio Manager sample reference");
    if (reference.frozen_benchmark_results_mutated !== false) {
      throw new Error("sample reference must deny frozen benchmark result mutation");
    }
    assertPortablePortfolioReference(reference);

    const views = [
      ["kernel_only", reference.kernel_only],
      ["adaptive_ask", reference.adaptive_ask],
    ];
    const reachable = new Set();
    const manifestDigests = new Set();
    for (const [name, view] of views) {
      if (!view || view.program !== "ask_portfolio_reference") throw new Error(`${name} Portfolio reference is missing or malformed`);
      assertExactPortfolioReferenceKeys(view, [
        "schema_version",
        "program",
        "portfolio_id",
        "repository_id",
        "scope_id",
        "lock_revision",
        "lock_digest",
        "required_portfolio_authority_context_digests",
        "required_high_impact_approval_grant_digests",
        "current_manifest",
        "selections",
        "mutable_latest_pointer_used",
        "runtime_activation_implied",
        "execution_implied",
        "effectiveness_implied",
      ], `${name} Portfolio reference`);
      assertExactPortfolioReferenceKeys(view.current_manifest, [
        "revision",
        "manifest_digest",
        "asset_set_digest",
      ], `${name} current manifest reference`);
      const authorityDigests = view.required_portfolio_authority_context_digests;
      if (!Array.isArray(authorityDigests) || authorityDigests.length === 0) {
        throw new Error(`${name} Portfolio reference must declare exact required authority contexts`);
      }
      if (stableCanonicalJson(authorityDigests) !== stableCanonicalJson([...new Set(authorityDigests)].sort())) {
        throw new Error(`${name} required authority contexts are not a deterministic set`);
      }
      const highImpactGrantDigests = view.required_high_impact_approval_grant_digests;
      if (!Array.isArray(highImpactGrantDigests)
        || stableCanonicalJson(highImpactGrantDigests) !== stableCanonicalJson([...new Set(highImpactGrantDigests)].sort())) {
        throw new Error(`${name} required high-impact approval grants are not a deterministic digest set`);
      }
      if (highImpactGrantDigests.length !== 0) {
        throw new Error(`${name} candidate-only checked sample cannot require high-impact activation approval`);
      }
      const authorityContexts = authorityDigests.map((digest) => {
        reachable.add(digest);
        return readContentAddressedJson({ storeRoot, digest }).value;
      });
      const verifiedLock = verifyPortfolioLock({
        storeRoot,
        lockDigest: view.lock_digest,
        trustedPortfolioAuthorityContexts: authorityContexts,
      });
      if (verifiedLock.lock.lock_revision !== view.lock_revision
        || verifiedLock.lock.current_manifest_digest !== view.current_manifest.manifest_digest
        || verifiedLock.lock.current_asset_set_digest !== view.current_manifest.asset_set_digest) {
        throw new Error(`${name} Portfolio lock/reference identity mismatch`);
      }
      addPortfolioLockReachability({ storeRoot, lockDigest: view.lock_digest, reachable });
      const currentClosure = verifiedLock.manifests.find((entry) => entry.manifest_digest === view.current_manifest.manifest_digest);
      if (!currentClosure || currentClosure.manifest.revision !== view.current_manifest.revision) {
        throw new Error(`${name} current manifest reference does not resolve exactly`);
      }
      if (currentClosure.manifest.source_revision !== reference.source_revision
        || currentClosure.manifest.registry.snapshot_digest !== reference.registry_snapshot_digest) {
        throw new Error(`${name} current manifest source/Registry binding mismatch`);
      }
      for (const closure of verifiedLock.manifests) manifestDigests.add(closure.manifest_digest);

      if (!Array.isArray(view.selections) || view.selections.length !== 1) {
        throw new Error(`${name} reference must contain exactly one deterministic selection`);
      }
      for (const selectionRef of view.selections) {
        assertExactPortfolioReferenceKeys(selectionRef, [
          "selection_object_digest",
          "selection_digest",
          "context_object_digest",
          "context_digest",
          "decision",
        ], `${name} selection reference`);
        reachable.add(selectionRef.selection_object_digest);
        reachable.add(selectionRef.context_object_digest);
        const verifiedSelection = verifyPortfolioSelection({
          storeRoot,
          selectionObjectDigest: selectionRef.selection_object_digest,
          trustedPortfolioAuthorityContexts: authorityContexts,
        }).selection;
        if (verifiedSelection.selection_digest !== selectionRef.selection_digest
          || verifiedSelection.context_object_digest !== selectionRef.context_object_digest
          || verifiedSelection.context_digest !== selectionRef.context_digest
          || verifiedSelection.decision !== selectionRef.decision) {
          throw new Error(`${name} selection reference does not match deterministic reconstruction`);
        }
        if (verifiedSelection.selected_assets.length !== 0) {
          throw new Error(`${name} checked sample must not imply an activated runtime Asset`);
        }
      }

      if (name === "kernel_only") {
        if (currentClosure.manifest.entries.length !== 0 || view.selections[0].decision !== "selected") {
          throw new Error("Kernel-only sample must be an explicit selected zero-Asset manifest");
        }
      } else if (currentClosure.manifest.entries.length === 0
        || currentClosure.manifest.entries.some((entry) => entry.assurance_lane !== "challenger"
          || entry.expected_registry_state !== "candidate"
          || !["shadow", "canary"].includes(entry.exposure.mode))
        || !["bypass", "downgrade"].includes(view.selections[0].decision)) {
        throw new Error("Adaptive ASK sample must remain candidate-only shadow/canary with a typed non-active decision");
      }
    }

    for (const manifestDigest of manifestDigests) {
      const manifest = readContentAddressedJson({ storeRoot, digest: manifestDigest }).value;
      reachable.add(manifest.registry.snapshot_digest);
      for (const entry of manifest.entries) {
        reachable.add(entry.asset.record_digest);
        reachable.add(entry.asset.content_digest);
      }
    }
    addAssetRegistryReachability({
      storeRoot,
      snapshotDigest: reference.registry_snapshot_digest,
      reachable,
    });

    const canonicalStoreRoot = realpathSync(storeRoot);
    const objects = listContentAddressedJson({ storeRoot: canonicalStoreRoot });
    const actualStoreFiles = collectSharedCasFiles(canonicalStoreRoot, "Portfolio Manager sample");
    const canonicalStoreFiles = objects
      .map(({ path }) => relative(canonicalStoreRoot, path).split(sep).join("/"))
      .sort();
    if (stableCanonicalJson(actualStoreFiles) !== stableCanonicalJson(canonicalStoreFiles)) {
      throw new Error("sample store must contain exactly canonical shared-CAS object paths");
    }
    const actualDigests = objects.map(({ digest }) => digest).sort();
    const reachableDigests = [...reachable].sort();
    if (stableCanonicalJson(actualDigests) !== stableCanonicalJson(reachableDigests)) {
      throw new Error("sample store contains an orphan or omits an exact reachable Portfolio/Registry object");
    }

    return {
      valid: true,
      objectCount: objects.length,
      finalLockDigest: reference.adaptive_ask.lock_digest,
    };
  } catch (error) {
    fail(errors, "Portfolio Manager", `checked-in sample verification failed: ${error.message}`);
    return { valid: false, objectCount: 0 };
  }
}

function assertEvolutionReferenceKeys(value, expectedKeys, label) {
  assertExactPortfolioReferenceKeys(value, expectedKeys, label);
}

function assertEvolutionDigest(value, label) {
  if (!SHA256_DIGEST_PATTERN.test(value ?? "")) throw new Error(`${label} must be a sha256 digest`);
}

function assertEvolutionAssetReference(value, label) {
  assertEvolutionReferenceKeys(value, ["asset_type", "stable_id", "version", "record_digest", "content_digest"], label);
  assertEvolutionDigest(value.record_digest, `${label}.record_digest`);
  assertEvolutionDigest(value.content_digest, `${label}.content_digest`);
}

function assertEvolutionPortfolioReference(value, label, { locked = false } = {}) {
  const keys = ["portfolio_id", "revision", "manifest_digest", "asset_set_digest"];
  if (locked) keys.push("lock_digest");
  assertEvolutionReferenceKeys(value, keys, label);
  assertEvolutionDigest(value.manifest_digest, `${label}.manifest_digest`);
  assertEvolutionDigest(value.asset_set_digest, `${label}.asset_set_digest`);
  if (locked) assertEvolutionDigest(value.lock_digest, `${label}.lock_digest`);
}

function assertEvolutionPortfolioAuthorityContextShape(value, label) {
  assertEvolutionReferenceKeys(value, [
    "schema_version",
    "object_kind",
    "portfolio_id",
    "repository_id",
    "scope_id",
    "predecessor_lock_digest",
    "transitions",
    "transition_basis_digest",
    "grants",
    "grant_basis_digest",
    "rollback_target",
    "authority",
    "context_digest",
  ], label);
  if (value.schema_version !== "1.0.0" || value.object_kind !== "portfolio_authority_context") {
    throw new Error(`${label} program/schema identity mismatch`);
  }
  assertEvolutionReferenceKeys(value.authority, ["kind", "authority_id", "authority_revision", "authority_evidence_digest"], `${label}.authority`);
  assertEvolutionDigest(value.authority.authority_evidence_digest, `${label}.authority.authority_evidence_digest`);
  assertEvolutionDigest(value.predecessor_lock_digest, `${label}.predecessor_lock_digest`);
  assertEvolutionDigest(value.transition_basis_digest, `${label}.transition_basis_digest`);
  assertEvolutionDigest(value.grant_basis_digest, `${label}.grant_basis_digest`);
  assertEvolutionDigest(value.context_digest, `${label}.context_digest`);
  if (!Array.isArray(value.transitions) || value.transitions.length === 0) throw new Error(`${label}.transitions must not be empty`);
  for (const [index, transition] of value.transitions.entries()) {
    assertEvolutionReferenceKeys(transition, ["manifest", "from_state", "to_state"], `${label}.transitions[${index}]`);
    assertEvolutionPortfolioReference(transition.manifest, `${label}.transitions[${index}].manifest`);
  }
  if (!Array.isArray(value.grants) || value.grants.length !== 0 || value.rollback_target !== null) {
    throw new Error(`${label} fixture must not claim a high-impact grant or implicit rollback transition`);
  }
}

function assertEvolutionReferenceShape(reference) {
  assertEvolutionReferenceKeys(reference, [
    "schema_version",
    "program",
    "source_revision",
    "tree_digest",
    "fixture_scope",
    "source_files",
    "foundation",
    "asset_lineage",
    "pre_result_roles",
    "artifacts",
    "application",
    "trusted_contexts",
    "contract_closure_meanings",
    "synthetic_evidence_provenance",
    "prompt_vertical",
    "boundaries",
  ], "Evolution sample reference");
  if (reference.schema_version !== "1.0.0" || reference.program !== "ask_evolution_loop_samples") {
    throw new Error("Evolution sample reference program/schema identity mismatch");
  }
  if (!/^[a-f0-9]{40}$/u.test(reference.source_revision ?? "")) throw new Error("Evolution sample source_revision must be an exact commit SHA");
  assertEvolutionDigest(reference.tree_digest, "Evolution sample tree_digest");
  if (reference.fixture_scope !== "local_deterministic_contract_test_only") {
    throw new Error("Evolution sample must remain a local deterministic contract-only fixture");
  }

  assertEvolutionReferenceKeys(reference.source_files, ["parent", "candidate"], "Evolution source_files");
  for (const [name, expectedPath] of [
    ["parent", "adapters/codex/prompts/skill-verify.md"],
    ["candidate", "docs/evolution-loop-sample-prompt-candidate.md"],
  ]) {
    const source = reference.source_files[name];
    assertEvolutionReferenceKeys(source, ["path", "raw_digest", "byte_length"], `Evolution source_files.${name}`);
    if (source.path !== expectedPath) throw new Error(`Evolution source_files.${name}.path drifted`);
    assertEvolutionDigest(source.raw_digest, `Evolution source_files.${name}.raw_digest`);
    if (!Number.isSafeInteger(source.byte_length) || source.byte_length < 1) throw new Error(`Evolution source_files.${name}.byte_length is invalid`);
  }

  assertEvolutionReferenceKeys(reference.foundation, ["copied_portfolio_object_count", "portfolio_reference", "portfolio_authority_contexts"], "Evolution foundation");
  if (!Number.isSafeInteger(reference.foundation.copied_portfolio_object_count) || reference.foundation.copied_portfolio_object_count < 1) {
    throw new Error("Evolution foundation copied_portfolio_object_count is invalid");
  }
  if (!Array.isArray(reference.foundation.portfolio_authority_contexts) || reference.foundation.portfolio_authority_contexts.length === 0) {
    throw new Error("Evolution foundation must contain exact Portfolio authority contexts");
  }
  reference.foundation.portfolio_authority_contexts.forEach((context, index) => (
    assertEvolutionPortfolioAuthorityContextShape(context, `Evolution foundation.portfolio_authority_contexts[${index}]`)
  ));

  assertEvolutionReferenceKeys(reference.asset_lineage, [
    "original_parent",
    "sample_baseline",
    "sample_candidate",
    "registry_snapshot_digest",
    "original_parent_bytes_preserved",
    "sample_baseline_content_changed",
    "candidate_is_only_content_changing_child",
    "eligibility_metadata_authority",
    "asset_lifecycle_authority_contexts",
  ], "Evolution asset_lineage");
  for (const name of ["original_parent", "sample_baseline", "sample_candidate"]) {
    assertEvolutionAssetReference(reference.asset_lineage[name], `Evolution asset_lineage.${name}`);
  }
  assertEvolutionDigest(reference.asset_lineage.registry_snapshot_digest, "Evolution asset_lineage.registry_snapshot_digest");
  assertEvolutionReferenceKeys(reference.asset_lineage.eligibility_metadata_authority, [
    "kind",
    "authority_id",
    "authority_revision",
    "scope",
    "authority_evidence_digest",
    "scoring_evidence_implied",
    "quality_evidence_implied",
    "effectiveness_implied",
    "production_eligibility_implied",
  ], "Evolution eligibility metadata authority");
  assertEvolutionDigest(reference.asset_lineage.eligibility_metadata_authority.authority_evidence_digest, "Evolution eligibility metadata authority.authority_evidence_digest");
  if (reference.asset_lineage.original_parent_bytes_preserved !== true
    || reference.asset_lineage.sample_baseline_content_changed !== false
    || reference.asset_lineage.candidate_is_only_content_changing_child !== true
    || reference.asset_lineage.eligibility_metadata_authority.scoring_evidence_implied !== false
    || reference.asset_lineage.eligibility_metadata_authority.quality_evidence_implied !== false
    || reference.asset_lineage.eligibility_metadata_authority.effectiveness_implied !== false
    || reference.asset_lineage.eligibility_metadata_authority.production_eligibility_implied !== false
    || !Array.isArray(reference.asset_lineage.asset_lifecycle_authority_contexts)
    || reference.asset_lineage.asset_lifecycle_authority_contexts.length !== 0) {
    throw new Error("Evolution Asset lineage fixture boundaries drifted");
  }

  assertEvolutionReferenceKeys(reference.pre_result_roles, ["baseline", "challenger"], "Evolution pre_result_roles");
  for (const name of ["baseline", "challenger"]) {
    const role = reference.pre_result_roles[name];
    assertEvolutionReferenceKeys(role, ["role", "portfolio", "registry_snapshot_digest", "selection_object_digest", "selection_digest", "selected_asset"], `Evolution pre_result_roles.${name}`);
    if (role.role !== name) throw new Error(`Evolution pre_result_roles.${name}.role drifted`);
    assertEvolutionPortfolioReference(role.portfolio, `Evolution pre_result_roles.${name}.portfolio`, { locked: true });
    assertEvolutionDigest(role.registry_snapshot_digest, `Evolution pre_result_roles.${name}.registry_snapshot_digest`);
    assertEvolutionDigest(role.selection_object_digest, `Evolution pre_result_roles.${name}.selection_object_digest`);
    assertEvolutionDigest(role.selection_digest, `Evolution pre_result_roles.${name}.selection_digest`);
    assertEvolutionAssetReference(role.selected_asset, `Evolution pre_result_roles.${name}.selected_asset`);
  }

  const artifactNames = ["candidate", "experiment", "recommendation", "action_proposal", "human_decision", "application_receipt"];
  assertEvolutionReferenceKeys(reference.artifacts, artifactNames, "Evolution artifacts");
  for (const name of artifactNames) {
    const artifact = reference.artifacts[name];
    assertEvolutionReferenceKeys(artifact, ["object_digest", "semantic_digest"], `Evolution artifacts.${name}`);
    assertEvolutionDigest(artifact.object_digest, `Evolution artifacts.${name}.object_digest`);
    assertEvolutionDigest(artifact.semantic_digest, `Evolution artifacts.${name}.semantic_digest`);
    if (artifact.object_digest === artifact.semantic_digest) throw new Error(`Evolution artifacts.${name} collapses object and semantic identity`);
  }

  assertEvolutionReferenceKeys(reference.application, ["gate_evidence_object_digest", "base_portfolio_lock_digest", "result_portfolio_lock_digest", "rollback_anchor"], "Evolution application");
  for (const field of ["gate_evidence_object_digest", "base_portfolio_lock_digest", "result_portfolio_lock_digest"]) {
    assertEvolutionDigest(reference.application[field], `Evolution application.${field}`);
  }
  assertEvolutionPortfolioReference(reference.application.rollback_anchor, "Evolution application.rollback_anchor");

  assertEvolutionReferenceKeys(reference.trusted_contexts, ["experiment", "evaluation", "human_decision", "asset_lifecycle", "portfolio_lifecycle", "high_impact_approval_grants"], "Evolution trusted_contexts");
  if (!Array.isArray(reference.trusted_contexts.experiment) || reference.trusted_contexts.experiment.length !== 1
    || !Array.isArray(reference.trusted_contexts.evaluation) || reference.trusted_contexts.evaluation.length !== 1
    || !Array.isArray(reference.trusted_contexts.human_decision) || reference.trusted_contexts.human_decision.length !== 1
    || !Array.isArray(reference.trusted_contexts.asset_lifecycle) || reference.trusted_contexts.asset_lifecycle.length !== 0
    || !Array.isArray(reference.trusted_contexts.portfolio_lifecycle) || reference.trusted_contexts.portfolio_lifecycle.length !== 3
    || !Array.isArray(reference.trusted_contexts.high_impact_approval_grants) || reference.trusted_contexts.high_impact_approval_grants.length !== 0) {
    throw new Error("Evolution trusted context inventory drifted");
  }
  const [experimentAuthority] = reference.trusted_contexts.experiment;
  assertEvolutionReferenceKeys(experimentAuthority, ["kind", "authority_id", "authority_revision", "authority_evidence_digest"], "Evolution trusted experiment authority");
  if (experimentAuthority.kind !== "external_evolution_experiment_authority") throw new Error("Evolution trusted experiment authority kind drifted");
  assertEvolutionDigest(experimentAuthority.authority_evidence_digest, "Evolution trusted experiment authority.authority_evidence_digest");
  const [evaluation] = reference.trusted_contexts.evaluation;
  assertEvolutionReferenceKeys(evaluation, ["authority", "dimensions", "causal_attribution", "reason_codes"], "Evolution trusted evaluation evidence");
  assertEvolutionReferenceKeys(evaluation.authority, ["kind", "authority_id", "authority_revision", "authority_evidence_digest", "experiment_digest", "verification_mode", "artifact_inventory_digest"], "Evolution trusted evaluation authority");
  assertEvolutionReferenceKeys(evaluation.dimensions, ["quality", "safety", "cost", "variance", "mechanism", "external_outcome"], "Evolution trusted evaluation dimensions");
  for (const name of ["quality", "safety", "cost", "variance", "mechanism", "external_outcome"]) {
    assertEvolutionReferenceKeys(evaluation.dimensions[name], ["status", "conclusion", "source_kind", "artifact_id", "artifact_digest", "causal_credit_applied", "factor_ids"], `Evolution trusted evaluation dimensions.${name}`);
  }
  assertEvolutionReferenceKeys(evaluation.causal_attribution, ["status", "factor_ids", "evidence_digests"], "Evolution trusted evaluation causal_attribution");
  const [decision] = reference.trusted_contexts.human_decision;
  assertEvolutionReferenceKeys(decision, ["schema_version", "object_kind", "proposal_digest", "action", "disposition", "reason_codes", "authority", "authority_implied", "decision_digest"], "Evolution trusted human decision");
  assertEvolutionReferenceKeys(decision.authority, ["kind", "authority_id", "authority_revision", "authority_evidence_digest"], "Evolution trusted human decision authority");
  reference.trusted_contexts.portfolio_lifecycle.forEach((context, index) => (
    assertEvolutionPortfolioAuthorityContextShape(context, `Evolution trusted_contexts.portfolio_lifecycle[${index}]`)
  ));

  const expectedClosureMeanings = [
    "six_artifact_full_closure_reconstructable",
    "untrusted_evaluation_authority_rejected",
    "untrusted_human_decision_authority_rejected",
    "decision_bound_portfolio_authority_preserves_rollback",
    "completed_receipt_binds_exact_successor_heads",
    "all_six_evolution_publications_are_idempotent",
    "semantic_digest_and_unknown_field_tamper_rejected",
    "missing_human_decision_rejected_before_mutation",
    "wrong_decision_evidence_digest_rejected",
    "stale_portfolio_predecessor_rejected",
    "untrusted_portfolio_activation_authority_rejected",
    "rollback_anchor_drift_rejected",
    "semantic_and_object_digests_remain_distinct",
    "insufficient_evidence_verified_exact_head_noop_without_implicit_retention",
    "evaluation_authority_experiment_transplant_rejected",
    "forged_completed_receipt_reconstruction_rejected",
    "target_portfolio_transplant_rejected",
    "candidate_reserved_experiment_authority_and_scope_closure",
    "evaluation_authority_role_collapse_rejected",
    "unreserved_human_decision_authority_rejected",
    "incomplete_evidence_affirmative_or_retention_mapping_rejected",
    "causal_and_dimension_source_semantics_closed",
  ];
  if (!Array.isArray(reference.contract_closure_meanings)
    || stableCanonicalJson([...reference.contract_closure_meanings].sort()) !== stableCanonicalJson([...expectedClosureMeanings].sort())) {
    throw new Error("Evolution contract_closure_meanings must contain the exact 22 required closure claims");
  }
  assertEvolutionReferenceKeys(reference.synthetic_evidence_provenance, [
    "fixture_only",
    "contract_test_scenario",
    "executed_benchmark_result",
    "real_scoring_result",
    "production_recommendation",
    "generalization_allowed",
    "external_outcome_evidence_present",
  ], "Evolution synthetic_evidence_provenance");
  if (reference.synthetic_evidence_provenance.fixture_only !== true
    || reference.synthetic_evidence_provenance.contract_test_scenario !== "expand_to_adopt_candidate_mechanics"
    || reference.synthetic_evidence_provenance.executed_benchmark_result !== false
    || reference.synthetic_evidence_provenance.real_scoring_result !== false
    || reference.synthetic_evidence_provenance.production_recommendation !== false
    || reference.synthetic_evidence_provenance.generalization_allowed !== false
    || reference.synthetic_evidence_provenance.external_outcome_evidence_present !== false) {
    throw new Error("Evolution synthetic evidence must remain fixture-only and non-generalizable");
  }
  assertEvolutionReferenceKeys(reference.prompt_vertical, ["sample_is_prompt_v2", "status", "stop_code", "generic_issue_197_projection_available"], "Evolution prompt_vertical");
  if (reference.prompt_vertical.sample_is_prompt_v2 !== false
    || reference.prompt_vertical.status !== "typed_stop"
    || reference.prompt_vertical.stop_code !== "prompt_v2_materialization_unavailable"
    || reference.prompt_vertical.generic_issue_197_projection_available !== false) {
    throw new Error("Evolution Prompt vertical must retain the typed prompt_v2_materialization_unavailable stop");
  }
  assertEvolutionReferenceKeys(reference.boundaries, ["prompt_v2_vertical_completed", "product_evidence_implied", "external_outcome_claimed", "autonomous_mutation", "mutable_latest_pointer_used", "frozen_benchmark_results_mutated"], "Evolution boundaries");
  if (Object.values(reference.boundaries).some((value) => value !== false)) {
    throw new Error("Evolution sample boundaries must all remain explicitly false");
  }
}

function assertPortableEvolutionReference(value, path = "reference") {
  if (typeof value === "string") {
    if (isAbsolute(value)) throw new Error(`${path} contains an absolute path`);
    if (/(?:^|[._-])latest(?:[._-]|$)/iu.test(value)) throw new Error(`${path} contains a mutable latest label`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => assertPortableEvolutionReference(entry, `${path}[${index}]`));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, entry] of Object.entries(value)) {
      if (/timestamp|created_at|updated_at/iu.test(key)) throw new Error(`${path}.${key} is time-dependent`);
      if (/(?:^|_)latest(?:_|$)/iu.test(key) && entry !== false) throw new Error(`${path}.${key} must explicitly deny mutable latest use`);
      assertPortableEvolutionReference(entry, `${path}.${key}`);
    }
  }
}

function collectReachableEvolutionDigests(value, available, reachable) {
  if (typeof value === "string") {
    if (available.has(value)) reachable.add(value);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry) => collectReachableEvolutionDigests(entry, available, reachable));
    return;
  }
  if (value && typeof value === "object") {
    Object.values(value).forEach((entry) => collectReachableEvolutionDigests(entry, available, reachable));
  }
}

function validateEvolutionLoopFixture(root, errors) {
  for (const path of REQUIRED_EVOLUTION_LOOP_PATHS) {
    if (!existsSync(resolve(root, path))) fail(errors, "Evolution loop", `required Evolution loop path is missing: ${path}`);
  }

  const referencePath = resolve(root, EVOLUTION_LOOP_REFERENCE_PATH);
  const storeRoot = resolve(root, EVOLUTION_LOOP_STORE_PATH);
  const portfolioReferencePath = resolve(root, PORTFOLIO_MANAGER_REFERENCE_PATH);
  const portfolioStoreRoot = resolve(root, PORTFOLIO_MANAGER_STORE_PATH);
  if (!existsSync(referencePath) || !existsSync(storeRoot) || !existsSync(portfolioReferencePath) || !existsSync(portfolioStoreRoot)) {
    return { valid: false, objectCount: 0 };
  }

  try {
    const reference = readJsonFileStrict(referencePath, "Evolution loop sample reference");
    assertEvolutionReferenceShape(reference);
    assertPortableEvolutionReference(reference);

    const sourceAssets = {
      parent: reference.asset_lineage.original_parent,
      candidate: reference.asset_lineage.sample_candidate,
    };
    for (const [name, source] of Object.entries(reference.source_files)) {
      const content = readContentAddressedJson({ storeRoot, digest: sourceAssets[name].content_digest }).value;
      const packaged = content.files?.find((file) => file.path === source.path);
      const bytes = packaged?.encoding === "base64" && typeof packaged.bytes_base64 === "string"
        ? Buffer.from(packaged.bytes_base64, "base64")
        : null;
      const digest = bytes ? `sha256:${createHash("sha256").update(bytes).digest("hex")}` : null;
      if (
        !bytes ||
        bytes.length !== source.byte_length ||
        digest !== source.raw_digest ||
        packaged.byte_length !== source.byte_length ||
        packaged.raw_digest !== source.raw_digest
      ) {
        throw new Error(`Evolution ${name} source bytes differ from the exact historical CAS reference`);
      }
    }

    const portfolioReference = readJsonFileStrict(portfolioReferencePath, "Portfolio Manager sample reference");
    if (stableCanonicalJson(reference.foundation.portfolio_reference) !== stableCanonicalJson(portfolioReference)) {
      throw new Error("Evolution foundation does not embed the exact checked Portfolio reference");
    }
    const foundationContextDigests = [...new Set([
      ...portfolioReference.kernel_only.required_portfolio_authority_context_digests,
      ...portfolioReference.adaptive_ask.required_portfolio_authority_context_digests,
    ])].sort();
    const expectedFoundationContexts = foundationContextDigests.map((digest) => (
      readContentAddressedJson({ storeRoot: portfolioStoreRoot, digest }).value
    ));
    if (stableCanonicalJson(reference.foundation.portfolio_authority_contexts) !== stableCanonicalJson(expectedFoundationContexts)) {
      throw new Error("Evolution foundation Portfolio authority contexts differ from the exact Portfolio sample objects");
    }

    const canonicalPortfolioStoreRoot = realpathSync(portfolioStoreRoot);
    const canonicalEvolutionStoreRoot = realpathSync(storeRoot);
    const portfolioFiles = collectSharedCasFiles(canonicalPortfolioStoreRoot, "Portfolio Manager sample");
    if (reference.foundation.copied_portfolio_object_count !== portfolioFiles.length) {
      throw new Error("Evolution copied Portfolio object count differs from the checked Portfolio store");
    }
    for (const path of portfolioFiles) {
      const evolutionPath = resolve(canonicalEvolutionStoreRoot, path);
      if (!existsSync(evolutionPath)
        || !readFileSync(resolve(canonicalPortfolioStoreRoot, path)).equals(readFileSync(evolutionPath))) {
        throw new Error(`Evolution shared CAS changed or omitted Portfolio sample object ${path}`);
      }
    }

    const artifacts = reference.artifacts;
    const closure = verifyEvolutionClosure({
      storeRoot,
      receiptObjectDigest: artifacts.application_receipt.object_digest,
      decisionObjectDigest: artifacts.human_decision.object_digest,
      proposalObjectDigest: artifacts.action_proposal.object_digest,
      candidateObjectDigest: artifacts.candidate.object_digest,
      experimentObjectDigest: artifacts.experiment.object_digest,
      recommendationObjectDigest: artifacts.recommendation.object_digest,
      trustedHumanDecisionAuthorities: reference.trusted_contexts.human_decision,
      trustedExperimentAuthorities: reference.trusted_contexts.experiment,
      trustedEvaluationAuthorities: reference.trusted_contexts.evaluation,
      trustedAssetAuthorityContexts: reference.trusted_contexts.asset_lifecycle,
      trustedPortfolioAuthorityContexts: reference.trusted_contexts.portfolio_lifecycle,
      trustedHighImpactApprovalGrants: reference.trusted_contexts.high_impact_approval_grants,
    });
    const semanticBindings = [
      ["candidate", closure.candidate.candidate_digest],
      ["experiment", closure.experiment.experiment_digest],
      ["recommendation", closure.recommendation.recommendation_digest],
      ["action_proposal", closure.proposal.proposal_digest],
      ["human_decision", closure.decision.decision_digest],
      ["application_receipt", closure.receipt.receipt_digest],
    ];
    for (const [name, semanticDigest] of semanticBindings) {
      if (artifacts[name].semantic_digest !== semanticDigest) throw new Error(`Evolution ${name} semantic digest reference drifted`);
    }
    if (stableCanonicalJson(reference.pre_result_roles) !== stableCanonicalJson(closure.experiment.roles)
      || stableCanonicalJson(reference.asset_lineage.sample_baseline) !== stableCanonicalJson(closure.candidate.parent_asset)
      || stableCanonicalJson(reference.asset_lineage.sample_candidate) !== stableCanonicalJson(closure.candidate.candidate_asset)
      || reference.asset_lineage.registry_snapshot_digest !== closure.candidate.registry.snapshot_digest) {
      throw new Error("Evolution candidate lineage or pre-result role reference drifted");
    }
    if (reference.application.base_portfolio_lock_digest !== closure.receipt.base_heads.portfolio_lock_digest
      || reference.application.result_portfolio_lock_digest !== closure.receipt.result_heads.portfolio_lock_digest
      || stableCanonicalJson(reference.application.rollback_anchor) !== stableCanonicalJson(closure.receipt.rollback_anchor)) {
      throw new Error("Evolution application reference differs from the verified receipt heads or rollback anchor");
    }

    const objects = listContentAddressedJson({ storeRoot: canonicalEvolutionStoreRoot });
    const byDigest = new Map(objects.map(({ digest, value }) => [digest, value]));
    const requiredRoots = [
      ...Object.values(artifacts).map(({ object_digest: digest }) => digest),
      reference.application.gate_evidence_object_digest,
      reference.application.base_portfolio_lock_digest,
      reference.application.result_portfolio_lock_digest,
      reference.asset_lineage.registry_snapshot_digest,
      ...foundationContextDigests,
      portfolioReference.kernel_only.lock_digest,
      portfolioReference.adaptive_ask.lock_digest,
      ...[portfolioReference.kernel_only, portfolioReference.adaptive_ask].flatMap((view) => (
        view.selections.flatMap((selection) => [selection.selection_object_digest, selection.context_object_digest])
      )),
      ...Object.values(reference.pre_result_roles).flatMap((role) => [role.portfolio.lock_digest, role.selection_object_digest]),
    ];
    for (const digest of requiredRoots) {
      if (!byDigest.has(digest)) throw new Error(`Evolution exact closure root is missing: ${digest}`);
    }
    const reachable = new Set();
    collectReachableEvolutionDigests(reference, byDigest, reachable);
    const queue = [...reachable];
    const traversed = new Set();
    while (queue.length > 0) {
      const digest = queue.shift();
      if (traversed.has(digest)) continue;
      traversed.add(digest);
      const before = new Set(reachable);
      collectReachableEvolutionDigests(byDigest.get(digest), byDigest, reachable);
      for (const candidate of reachable) if (!before.has(candidate)) queue.push(candidate);
    }
    const actualStoreFiles = collectSharedCasFiles(canonicalEvolutionStoreRoot, "Evolution loop sample");
    const canonicalStoreFiles = objects
      .map(({ path }) => relative(canonicalEvolutionStoreRoot, path).split(sep).join("/"))
      .sort();
    if (stableCanonicalJson(actualStoreFiles) !== stableCanonicalJson(canonicalStoreFiles)) {
      throw new Error("Evolution sample store must contain exactly canonical shared-CAS object paths");
    }
    if (stableCanonicalJson(objects.map(({ digest }) => digest).sort()) !== stableCanonicalJson([...reachable].sort())) {
      throw new Error("Evolution sample store contains an orphan or omits an exact full reachable closure object");
    }

    return {
      valid: true,
      objectCount: objects.length,
      receiptObjectDigest: artifacts.application_receipt.object_digest,
    };
  } catch (error) {
    fail(errors, "Evolution loop", `checked-in sample verification failed: ${error.message}`);
    return { valid: false, objectCount: 0 };
  }
}

function validateCheckedPromptV2PreregistrationFixture(root, manifest, errors) {
  let missing = false;
  for (const [manifestKey, paths] of Object.entries(REQUIRED_PROMPT_V2_PREREGISTRATION_PATHS)) {
    for (const path of paths) {
      if (!existsSync(resolve(root, path))) {
        fail(errors, "Prompt v2 preregistration", `required Prompt v2 preregistration path is missing: ${path}`);
        missing = true;
      }
      if (!manifest?.[manifestKey]?.includes(path)) {
        fail(errors, "Prompt v2 preregistration", `manifest.json.${manifestKey} must list ${path}`);
      }
    }
  }
  const fixtureRoot = resolve(root, PROMPT_V2_PREREGISTRATION_FIXTURE_ROOT);
  if (!existsSync(fixtureRoot)) {
    fail(errors, "Prompt v2 preregistration", `required Prompt v2 preregistration path is missing: ${PROMPT_V2_PREREGISTRATION_FIXTURE_ROOT}`);
    return { valid: false, objectCount: 0 };
  }
  if (missing) return { valid: false, objectCount: 0 };
  try {
    const summary = verifyPromptV2PreregistrationFixture({ root: fixtureRoot });
    return { valid: true, ...summary };
  } catch (error) {
    fail(errors, "Prompt v2 preregistration", `checked-in result-blind fixture verification failed: ${error.message}`);
    return { valid: false, objectCount: 0 };
  }
}

function validateEpicAdmissionWorkPackagePlanContract(root, errors) {
  const result = validateRepositoryEpicAdmissionWorkPackagePlan({ root });
  for (const contractIssue of result.issues) {
    fail(errors, "epic admission and Work Package Plan", `${contractIssue.code} ${contractIssue.path}: ${contractIssue.message}`);
  }
  return {
    valid: result.issues.length === 0,
    policyId: result.policy?.policy_id ?? "unavailable",
    decision: result.decision?.effective_decision ?? "unavailable",
    planId: result.plan?.plan_id ?? "unavailable",
    planRevision: result.plan?.plan_revision ?? "unavailable",
    planDigest: result.plan?.plan_digest ?? "unavailable",
    planContentDigest: result.context?.current_plan_ref?.plan_content_digest ?? "unavailable",
    supersededPlan: result.plan?.supersedes_plan_ref
      ? `${result.plan.supersedes_plan_ref.plan_id}@${result.plan.supersedes_plan_ref.plan_revision}`
      : "none",
    packageCount: result.plan?.packages?.length ?? 0,
    caseCount: result.caseCount ?? 0,
  };
}

function buildReport({ manifest, skillDirectories, skillGroupChecks, planeChecks, routingChecks, skillChecks, contextMetadataChecks, improvementLedgerChecks, domainRuleLedgerChecks, claudeAdapterChecks, executionEnvelopeChecks, adapterRuntimeProfileChecks, verificationProofPolicyChecks, lifecycleArtifactChecks, lifecycleTraceabilityChecks, epicAdmissionWorkPackagePlanChecks, reviewSignalRegistryChecks, portfolioCatalogChecks, portfolioPolicyChecks, portfolioDesignAdmissionChecks, portfolioDesignReviewChecks, pathChecks, staleFindings }) {
  const manifestSkills = Array.isArray(manifest?.skills) ? [...manifest.skills].sort() : [];
  const missingDirectories = manifestSkills.filter((skill) => !skillDirectories.includes(skill));
  const extraDirectories = skillDirectories.filter((skill) => !manifestSkills.includes(skill));
  const skillCount = manifestSkills.length;
  const target = manifest?.design?.quality_target ?? "unknown";
  const staleSkillCountFindings = staleFindings.filter((finding) => finding.kind === "skill-count");

  const lines = [
    "# Validation Report",
    "",
    "Static packaging checks. This does not prove runtime behavior; it catches drift before use.",
    "",
    "Generated by `node scripts/validate-repo.mjs --write-report`.",
    "",
    "## Epic admission and Work Package Plan",
    "",
    `- policy, decision, current-context, and plan validation: ${epicAdmissionWorkPackagePlanChecks.valid ? "ok" : "invalid"}`,
    `- policy ID: ${epicAdmissionWorkPackagePlanChecks.policyId}`,
    `- effective admission decision: ${epicAdmissionWorkPackagePlanChecks.decision}`,
    `- current plan: ${epicAdmissionWorkPackagePlanChecks.planId}@${epicAdmissionWorkPackagePlanChecks.planRevision}`,
    `- current plan digest: ${epicAdmissionWorkPackagePlanChecks.planDigest}`,
    `- current plan content digest: ${epicAdmissionWorkPackagePlanChecks.planContentDigest}`,
    `- explicit predecessor: ${epicAdmissionWorkPackagePlanChecks.supersededPlan}`,
    `- planned packages / fixture cases: ${epicAdmissionWorkPackagePlanChecks.packageCount} / ${epicAdmissionWorkPackagePlanChecks.caseCount}`,
    "",
    "## Adaptive ASK portfolio catalog",
    "",
    `- catalog and similarity validation: ${portfolioCatalogChecks.valid ? "ok" : "invalid"}`,
    `- primary fixtures: ${portfolioCatalogChecks.primaryFixtureCount}`,
    `- calibration fixtures: ${portfolioCatalogChecks.calibrationFixtureCount}`,
    `- primary domains: ${portfolioCatalogChecks.domainCount}`,
    `- backend/API/security primary fixtures: ${portfolioCatalogChecks.backendApiSecurityCount}`,
    `- deterministic pairs: ${portfolioCatalogChecks.pairCount}`,
    `- maximum similarity: ${portfolioCatalogChecks.maximumSimilarityScore}`,
    `- catalog digest: ${portfolioCatalogChecks.catalogDigest}`,
    `- similarity report digest: ${portfolioCatalogChecks.reportDigest}`,
    "",
    "## Adaptive ASK portfolio policy contracts",
    "",
    `- manifest and child policy validation: ${portfolioPolicyChecks.valid ? "ok" : "invalid"}`,
    `- policy revision: ${portfolioPolicyChecks.policyRevision}`,
    `- policy status: ${portfolioPolicyChecks.policyStatus}`,
    `- policy manifest digest: ${portfolioPolicyChecks.manifestDigest}`,
    `- admission gates: ${portfolioPolicyChecks.admissionGateCount}`,
    `- lifecycle states: ${portfolioPolicyChecks.lifecycleStateCount}`,
    `- requirement kinds: ${portfolioPolicyChecks.requirementKindCount}`,
    `- frequency / impact bands: ${portfolioPolicyChecks.frequencyBandCount} / ${portfolioPolicyChecks.impactBandCount}`,
    `- ceiling / floor median threshold: ${portfolioPolicyChecks.ceilingThreshold} / ${portfolioPolicyChecks.floorThreshold}`,
    "",
    "## Adaptive ASK portfolio design pre-admission",
    "",
    `- manifest, records, and review package validation: ${portfolioDesignAdmissionChecks.valid ? "ok" : "invalid"}`,
    `- design revision: ${portfolioDesignAdmissionChecks.revision}`,
    `- design lifecycle state: ${portfolioDesignAdmissionChecks.designLifecycleState}`,
    `- bound policy revision: ${portfolioDesignAdmissionChecks.policyRevision}`,
    `- design record count: ${portfolioDesignAdmissionChecks.recordCount}`,
    `- pending independent review: ${portfolioDesignAdmissionChecks.pendingIndependentReviewCount}`,
    `- approved or rejected reviews generated: ${portfolioDesignAdmissionChecks.approvedReviewCount}`,
    `- design manifest digest: ${portfolioDesignAdmissionChecks.manifestDigest}`,
    `- design review package digest: ${portfolioDesignAdmissionChecks.reviewPackageDigest}`,
    "",
    "## Adaptive ASK portfolio independent design review",
    "",
    `- independent review and reviewed-state validation: ${portfolioDesignReviewChecks.valid ? "ok" : "invalid"}`,
    `- review revision: ${portfolioDesignReviewChecks.reviewRevision}`,
    `- reviewed HEAD: ${portfolioDesignReviewChecks.reviewedHeadSha}`,
    `- reviewer identity / class: ${portfolioDesignReviewChecks.reviewerIdentity} / ${portfolioDesignReviewChecks.reviewerClass}`,
    `- human review: ${portfolioDesignReviewChecks.humanReview}`,
    `- reviewed fixtures: ${portfolioDesignReviewChecks.reviewedFixtureCount}`,
    `- passed portfolio dimensions: ${portfolioDesignReviewChecks.passedPortfolioDimensionCount}`,
    `- projected state: ${portfolioDesignReviewChecks.projectedState}`,
    `- final admission implied: ${portfolioDesignReviewChecks.finalAdmissionImplied}`,
    `- implementation authorized: ${portfolioDesignReviewChecks.implementationAuthorized}`,
    `- independent review digest: ${portfolioDesignReviewChecks.reviewRecordDigest}`,
    `- reviewed-state projection digest: ${portfolioDesignReviewChecks.projectionDigest}`,
    "",
    "## Manifest / directory consistency",
    "",
    `- Skills in manifest: ${skillCount}`,
    `- Skill directories: ${skillDirectories.length}`,
    `- Missing directories: ${missingDirectories.length > 0 ? missingDirectories.join(", ") : "none"}`,
    `- Extra directories: ${extraDirectories.length > 0 ? extraDirectories.join(", ") : "none"}`,
    "",
    "## Skill group checks",
    "",
    ...(skillGroupChecks.length > 0
      ? [
          ...skillGroupChecks.map((check) => `- \`${check.group}\`: skills=${check.count}${check.count === 0 ? " (empty)" : ""}`),
          `- Allowed multi-group skills: ${Array.isArray(manifest?.allowed_multi_group_skills) && manifest.allowed_multi_group_skills.length > 0 ? manifest.allowed_multi_group_skills.join(", ") : "none"}`,
        ]
      : ["- `manifest.json.skill_groups`: missing or invalid"]),
    "",
    "## Routing manifest checks",
    "",
    `- routing section present: ${routingChecks.present ? "ok" : "missing"}`,
    `- task classes: ${routingChecks.taskClasses.length > 0 ? routingChecks.taskClasses.join(", ") : "none"}`,
    `- operating modes: ${routingChecks.operatingModes.length > 0 ? routingChecks.operatingModes.join(", ") : "none"}`,
    `- default route entries: ${routingChecks.defaultRoutes.length}`,
    `- route override preserved: ${routingChecks.routeOverridePreserved ? "ok" : "invalid"}`,
    `- hard_stop limited to AGENTS approval-required surfaces: ${routingChecks.riskGateHardStopLimited ? "ok" : "invalid"}`,
    `- unsupported adapter capability downgrade preserved: ${routingChecks.unsupportedCapabilityDowngrade ? "ok" : "invalid"}`,
    `- plane assignments: ${SKILL_PLANES.map((plane) => `${plane}=${planeChecks.assignments[plane] ?? 0}`).join(", ")}`,
    `- projection packs: ${planeChecks.projectionPacks.map((pack) => `${pack.name}=${pack.skillCount}`).join(", ") || "none"}`,
    `- cross-plane transitions: ${planeChecks.crossPlaneTransitions.length}`,
    `- adapter capability gate: ${planeChecks.capabilityGate ? "ok" : "not applicable"}`,
    `- machine-readable capability gate: ${routingChecks.adapterCapabilityGate ? "ok" : "invalid"}`,
    "",
    "## Skill section checks",
    "",
    ...skillChecks.map(
      (check) => `- \`${check.path}\`: words=${check.words}, name_ok=${check.nameOk ? "True" : "False"}, missing=${check.missing.length > 0 ? check.missing.join(", ") : "none"}`,
    ),
    "",
    "## Execution Envelope checks",
    "",
    `- canonical contract: ${executionEnvelopeChecks.contractPresent ? "ok" : "missing"}`,
    `- manifest doc/schema paths: ${executionEnvelopeChecks.docListed && executionEnvelopeChecks.schemaListed ? "ok" : "invalid"}`,
    `- Claude plugin contract/schema projection: ${executionEnvelopeChecks.pluginProjection.every((check) => check.ok) ? "ok" : "invalid"}`,
    `- session state uses envelope as control state: ${executionEnvelopeChecks.sessionState ? "ok" : "invalid"}`,
    `- canonical skills reference the contract: ${executionEnvelopeChecks.skills.every((check) => check.ok) ? "ok" : "invalid"}`,
    `- adapter prompts reference the contract: ${executionEnvelopeChecks.adapters.every((check) => check.ok) ? "ok" : "invalid"}`,
    "",
    "## Adapter runtime profile checks",
    "",
    `- canonical boundary contract: ${adapterRuntimeProfileChecks.contractPresent ? "ok" : "missing"}`,
    `- machine-readable profile/evidence schemas: ${adapterRuntimeProfileChecks.schemaPresent && adapterRuntimeProfileChecks.evidenceSchemaPresent ? "ok" : "missing"}`,
    `- normalized event schema registry: ${adapterRuntimeProfileChecks.eventSchemaRegistryPresent ? "ok" : "missing"}`,
    `- required adapter fixtures: ${adapterRuntimeProfileChecks.fixturePresent && adapterRuntimeProfileChecks.evidenceFixturePresent && adapterRuntimeProfileChecks.requiredAdaptersPresent && adapterRuntimeProfileChecks.profiles.every((profile) => profile.ok) ? "ok" : "invalid"}`,
    "",
    "## Verification proof policy checks",
    "",
    `- canonical policy: ${verificationProofPolicyChecks.valid ? "ok" : "invalid"}`,
    `- policy ref: ${verificationProofPolicyChecks.policyRef}`,
    `- proof paths: ${verificationProofPolicyChecks.pathCount}`,
    `- compact eligibility facts / formal triggers / protected compact claims: ${verificationProofPolicyChecks.compactEligibilityFactCount} / ${verificationProofPolicyChecks.formalTriggerCount} / ${verificationProofPolicyChecks.protectedCompactClaimCount}`,
    `- Compact Proof / formal baseline artifact bytes: ${verificationProofPolicyChecks.compactBytes} / ${verificationProofPolicyChecks.formalBaselineBytes}`,
    `- generated localized / immutable pre-compact verification prompt bytes: ${verificationProofPolicyChecks.generatedPromptBytes} / ${verificationProofPolicyChecks.generatedPromptBaselineBytes}`,
    `- whole-prompt byte difference (current minus historical baseline): ${verificationProofPolicyChecks.generatedPromptByteDelta}; descriptive comparison, no reduction threshold or effectiveness claim`,
    "",
    "## Lifecycle artifact contract checks",
    "",
    `- canonical contract: ${lifecycleArtifactChecks.contractPresent ? "ok" : "missing"}`,
    `- chain fixtures: ${lifecycleArtifactChecks.fixturePresent ? "ok" : "missing"}`,
    `- canonical skills reference the contract: ${lifecycleArtifactChecks.skills.every((check) => check.ok) ? "ok" : "invalid"}`,
    `- Claude/Codex prompts reference the contract: ${lifecycleArtifactChecks.adapters.every((check) => check.ok) ? "ok" : "invalid"}`,
    `- scenarios: ${lifecycleArtifactChecks.scenarios.length > 0 && lifecycleArtifactChecks.scenarios.every((scenario) => scenario.ok) ? lifecycleArtifactChecks.scenarios.map((scenario) => scenario.id).join(", ") : "invalid"}`,
    "",
    "## Lifecycle traceability checks",
    "",
    `- canonical contract: ${lifecycleTraceabilityChecks.contractPresent ? "ok" : "missing"}`,
    `- chain fixtures: ${lifecycleTraceabilityChecks.fixturePresent ? "ok" : "missing"}`,
    `- relevant skills reference the contract: ${lifecycleTraceabilityChecks.skills.every((check) => check.ok) ? "ok" : "invalid"}`,
    `- scenarios: ${lifecycleTraceabilityChecks.scenarios.length > 0 && lifecycleTraceabilityChecks.scenarios.every((scenario) => scenario.ok) ? lifecycleTraceabilityChecks.scenarios.map((scenario) => scenario.id).join(", ") : "invalid"}`,
    "",
    "## Review signal registry checks",
    "",
    `- canonical registry: ${reviewSignalRegistryChecks.present ? "ok" : "missing"}`,
    `- heavy gate set: ${reviewSignalRegistryChecks.gates ? "ok" : "invalid"}`,
    `- signal mappings: ${reviewSignalRegistryChecks.signals ? "ok" : "invalid"}`,
    `- router trigger coverage: ${reviewSignalRegistryChecks.coverage ? "ok" : "invalid"}`,
    `- Claude plugin projection: ${reviewSignalRegistryChecks.pluginProjection ? "ok" : "invalid"}`,
    "",
    "## Context template status checks",
    "",
    ...contextMetadataChecks.map((check) => `- \`${check.path}\`: context_status=${check.status}, metadata=${check.metadataOk ? "ok" : "invalid"}`),
    "",
    "## Improvement ledger checks",
    "",
    ...(improvementLedgerChecks.length > 0
      ? improvementLedgerChecks.map(
          (check) => `- \`${check.path}\`: ledger_status=${check.status}, metadata=${check.metadataOk ? "ok" : "invalid"}, rows=${check.rowCount}, validation=${check.validationOk ? "ok" : "invalid"}`,
        )
      : ["- `docs/ai/improvement-ledger.md`: not present"]),
    "",
    "## Domain rule ledger checks",
    "",
    ...(domainRuleLedgerChecks.length > 0
      ? domainRuleLedgerChecks.map(
          (check) => `- \`${check.path}\`: ledger_status=${check.status}, metadata=${check.metadataOk ? "ok" : "invalid"}, rows=${check.rowCount}, validation=${check.validationOk ? "ok" : "invalid"}`,
        )
      : ["- `docs/ai/domain-rule-ledger.md`: not present"]),
    "",
    "## Claude adapter checks",
    "",
    ...claudeAdapterChecks.requiredAdapterPaths.map((check) => `- \`${check.path}\`: ${check.ok ? "ok" : "missing"}`),
    "",
    "## Codex adapter checks",
    "",
    ...claudeAdapterChecks.requiredCodexAdapterPaths.map((check) => `- \`${check.path}\`: ${check.ok ? "ok" : "missing"}`),
    "",
    "## Core kernel installer checks",
    "",
    `- installer present: ${claudeAdapterChecks.coreInstaller.installerPresent ? "ok" : "missing"}`,
    `- reads manifest skills: ${claudeAdapterChecks.coreInstaller.readsManifestSkills ? "ok" : "invalid"}`,
    `- writes install state: ${claudeAdapterChecks.coreInstaller.writesInstallState ? "ok" : "invalid"}`,
    `- dry-run supported: ${claudeAdapterChecks.coreInstaller.hasDryRun ? "ok" : "invalid"}`,
    `- managed AGENTS.md merge supported: ${claudeAdapterChecks.coreInstaller.hasMergeAgents ? "ok" : "invalid"}`,
    `- stale managed projection reporting: ${claudeAdapterChecks.coreInstaller.hasStaleReporting ? "ok" : "invalid"}`,
    `- prune supported: ${claudeAdapterChecks.coreInstaller.hasPrune ? "ok" : "invalid"}`,
    `- prune hash verification: ${claudeAdapterChecks.coreInstaller.verifiesPruneHash ? "ok" : "invalid"}`,
    `- prune limited to managed files: ${claudeAdapterChecks.coreInstaller.prunesManagedFileOnly ? "ok" : "invalid"}`,
    `- no Codex-specific projection by default: ${claudeAdapterChecks.coreInstaller.avoidsCodexProjectionDefault ? "ok" : "invalid"}`,
    `- core immutable assets always core-owned: ${claudeAdapterChecks.coreInstaller.alwaysOwnsImmutableAssets ? "ok" : "invalid"}`,
    "",
    "## Codex adapter installer checks",
    "",
    `- installer present: ${claudeAdapterChecks.codexInstaller.installerPresent ? "ok" : "missing"}`,
    `- reads manifest skills: ${claudeAdapterChecks.codexInstaller.readsManifestSkills ? "ok" : "invalid"}`,
    `- writes Codex install state: ${claudeAdapterChecks.codexInstaller.writesCodexInstallState ? "ok" : "invalid"}`,
    `- workflow profiles: ${claudeAdapterChecks.codexInstaller.hasWorkflowProfiles ? "ok" : "invalid"}`,
    `- skill closure validation: ${claudeAdapterChecks.codexInstaller.validatesSkillClosure ? "ok" : "invalid"}`,
    `- router reachability closure: ${claudeAdapterChecks.codexInstaller.validatesRouterReachabilityClosure ? "ok" : "invalid"}`,
    `- installed-reference validation: ${claudeAdapterChecks.codexInstaller.validatesInstalledReferences ? "ok" : "invalid"}`,
    `- prompt/command stale lifecycle: ${claudeAdapterChecks.codexInstaller.managesPromptCommandStale ? "ok" : "invalid"}`,
    `- projects .agents/skills: ${claudeAdapterChecks.codexInstaller.projectsAgentsSkills ? "ok" : "invalid"}`,
    `- installs prompt templates: ${claudeAdapterChecks.codexInstaller.installsPrompts ? "ok" : "invalid"}`,
    `- installs command templates: ${claudeAdapterChecks.codexInstaller.installsCommand ? "ok" : "invalid"}`,
    `- lifecycle contract asset projected: ${claudeAdapterChecks.codexInstaller.projectsLifecycleContract ? "ok" : "invalid"}`,
    `- skill-only contract dependencies resolved: ${claudeAdapterChecks.codexInstaller.resolvesSkillOnlyAssets ? "ok" : "invalid"}`,
    `- core asset ownership preserved: ${claudeAdapterChecks.codexInstaller.preservesCoreAssets ? "ok" : "invalid"}`,
    `- spec route requires Work Package Compiler: ${claudeAdapterChecks.codexInstaller.requiresWorkPackageCompiler ? "ok" : "invalid"}`,
    `- dry-run supported: ${claudeAdapterChecks.codexInstaller.hasDryRun ? "ok" : "invalid"}`,
    `- managed AGENTS.md merge supported: ${claudeAdapterChecks.codexInstaller.hasMergeAgents ? "ok" : "invalid"}`,
    `- skip AGENTS.md supported: ${claudeAdapterChecks.codexInstaller.hasSkipAgents ? "ok" : "invalid"}`,
    `- stale Codex projection reporting: ${claudeAdapterChecks.codexInstaller.hasStaleReporting ? "ok" : "invalid"}`,
    `- prune supported: ${claudeAdapterChecks.codexInstaller.hasPrune ? "ok" : "invalid"}`,
    `- prune hash verification: ${claudeAdapterChecks.codexInstaller.verifiesPruneHash ? "ok" : "invalid"}`,
    `- prune limited to managed files: ${claudeAdapterChecks.codexInstaller.prunesManagedFileOnly ? "ok" : "invalid"}`,
    `- no hooks/telemetry/external effects: ${claudeAdapterChecks.codexInstaller.avoidsHooksTelemetryExternal ? "ok" : "invalid"}`,
    "",
    "## Local observability checks",
    "",
    `- config present: ${claudeAdapterChecks.localObservability.configPresent ? "ok" : "missing"}`,
    `- event store local: ${claudeAdapterChecks.localObservability.eventStoreLocal ? "ok" : "invalid"}`,
    `- report dir local: ${claudeAdapterChecks.localObservability.reportDirLocal ? "ok" : "invalid"}`,
    `- session boundary fallback enabled: ${claudeAdapterChecks.localObservability.sessionBoundaryFallbackEnabled ? "ok" : "invalid"}`,
    `- session boundary source is session_id: ${claudeAdapterChecks.localObservability.sessionBoundarySource ? "ok" : "invalid"}`,
    `- command attempt capture enabled: ${claudeAdapterChecks.localObservability.commandAttemptCaptureEnabled ? "ok" : "invalid"}`,
    `- external publication disabled: ${claudeAdapterChecks.localObservability.externalPublicationDisabled ? "ok" : "invalid"}`,
    `- raw prompt storage disabled: ${claudeAdapterChecks.localObservability.rawPromptStorageDisabled ? "ok" : "invalid"}`,
    `- sensitive storage disabled: ${claudeAdapterChecks.localObservability.sensitiveStorageDisabled ? "ok" : "invalid"}`,
    `- HTTP hooks disabled: ${claudeAdapterChecks.localObservability.httpHooksDisabled ? "ok" : "invalid"}`,
    `- webhook hooks disabled: ${claudeAdapterChecks.localObservability.webhookHooksDisabled ? "ok" : "invalid"}`,
    `- commit events disabled: ${claudeAdapterChecks.localObservability.commitEventsDisabled ? "ok" : "invalid"}`,
    `- lifecycle enforcement is policy-only: ${claudeAdapterChecks.localObservability.lifecyclePolicyOnly ? "declared" : "invalid"}`,
    `- retention policy declared: ${claudeAdapterChecks.localObservability.retentionConfigured ? "declared" : "invalid"}`,
    `- rotation policy declared: ${claudeAdapterChecks.localObservability.rotationConfigured ? "declared" : "invalid"}`,
    `- schema mismatch policy declared: ${claudeAdapterChecks.localObservability.schemaMismatchQuarantines ? "declared" : "invalid"}`,
    `- deduplication policy declared: ${claudeAdapterChecks.localObservability.deduplicationKeyEventId ? "declared" : "invalid"}`,
    `- schema migration policy declared: ${claudeAdapterChecks.localObservability.schemaMigrationManualReview ? "declared" : "invalid"}`,
    `- detach/purge policy documented: ${claudeAdapterChecks.localObservability.optOutDocumented ? "ok" : "invalid"}`,
    `- Bash hooks use command_attempt: ${claudeAdapterChecks.localObservability.bashHooksUseCommandAttempt ? "ok" : "invalid"}`,
    `- command_attempt separated from verification_attempt: ${claudeAdapterChecks.localObservability.metricsRecorderCommandAttemptSeparate ? "ok" : "invalid"}`,
    `- runtime-health surface present: ${claudeAdapterChecks.localObservability.metricsRecorderRuntimeHealthSurface ? "ok" : "invalid"}`,
    "",
    "## External publication safety checks",
    "",
    `- operation automation skill absent: ${claudeAdapterChecks.operationAutomationSkillAbsent ? "ok" : "invalid"}`,
    `- operation automation manifest group empty: ${claudeAdapterChecks.operationAutomationGroupEmpty ? "ok" : "invalid"}`,
    `- no HTTP hook handlers enabled: ${claudeAdapterChecks.externalPublicationSafety.noHttpHookHandlers ? "ok" : "invalid"}`,
    `- no webhook hook handlers enabled: ${claudeAdapterChecks.externalPublicationSafety.noWebhookHookHandlers ? "ok" : "invalid"}`,
    `- no external destination enabled: ${claudeAdapterChecks.externalPublicationSafety.noExternalDestinationEnabled ? "ok" : "invalid"}`,
    "",
    "## Schema path checks",
    "",
    ...claudeAdapterChecks.schemaPaths.map((check) => `- \`${check.path}\`: exists=${check.ok ? "yes" : "no"}, json=${check.validJson ? "ok" : "invalid"}, schema=${check.hasSchema ? "ok" : "missing"}`),
    "",
    "## Pattern B GitHub Actions adapter checks",
    "",
    `- template present: ${claudeAdapterChecks.patternBGitHubAction.present ? "ok" : "missing"}`,
    `- issue_comment trigger: ${claudeAdapterChecks.patternBGitHubAction.hasIssueCommentTrigger ? "ok" : "invalid"}`,
    `- pull_request_review_comment trigger: ${claudeAdapterChecks.patternBGitHubAction.hasReviewCommentTrigger ? "ok" : "invalid"}`,
    `- @claude review guard: ${claudeAdapterChecks.patternBGitHubAction.hasMentionGuard ? "ok" : "invalid"}`,
    `- trusted actor guard: ${claudeAdapterChecks.patternBGitHubAction.hasTrustedActorGuard ? "ok" : "invalid"}`,
    `- fork PR guard: ${claudeAdapterChecks.patternBGitHubAction.hasForkGuard ? "ok" : "invalid"}`,
    `- PR diff captured before Claude: ${claudeAdapterChecks.patternBGitHubAction.capturesPrDiff ? "ok" : "invalid"}`,
    `- PR head checkout before Claude: ${claudeAdapterChecks.patternBGitHubAction.checksOutPrHead ? "ok" : "invalid"}`,
    `- PR head SHA verified: ${claudeAdapterChecks.patternBGitHubAction.verifiesPrHeadSha ? "ok" : "invalid"}`,
    `- prompt states PR head evidence boundary: ${claudeAdapterChecks.patternBGitHubAction.promptStatesPrHeadWorkspace ? "ok" : "invalid"}`,
    `- no always-on pull_request trigger: ${claudeAdapterChecks.patternBGitHubAction.noAlwaysOnPullRequestTrigger ? "ok" : "invalid"}`,
    `- no literal secret: ${claudeAdapterChecks.patternBGitHubAction.noSecretLiteral ? "ok" : "invalid"}`,
    `- no auto-merge/deploy/release action: ${claudeAdapterChecks.patternBGitHubAction.noAutoMergeDeployRelease ? "ok" : "invalid"}`,
    "",
    "## Claude adapter installer projection checks",
    "",
    `- installer present: ${claudeAdapterChecks.installerProjection.installerPresent ? "ok" : "missing"}`,
    `- default review skills projected: ${claudeAdapterChecks.installerProjection.missingDefaultReviewSkills.length === 0 ? "ok" : `missing ${claudeAdapterChecks.installerProjection.missingDefaultReviewSkills.join(", ")}`}`,
    `- command templates projected: ${claudeAdapterChecks.installerProjection.missingCommandTemplates.length === 0 ? "ok" : `missing ${claudeAdapterChecks.installerProjection.missingCommandTemplates.join(", ")}`}`,
    `- profiles: ${claudeAdapterChecks.installerProjection.hasProfiles ? "ok" : "invalid"}`,
    `- core state validation: ${claudeAdapterChecks.installerProjection.validatesCoreState ? "ok" : "invalid"}`,
    `- command closure validation: ${claudeAdapterChecks.installerProjection.validatesCommandClosure ? "ok" : "invalid"}`,
    `- routing closure validation: ${claudeAdapterChecks.installerProjection.validatesRoutingClosure ? "ok" : "invalid"}`,
    `- command assets projection: ${claudeAdapterChecks.installerProjection.installsCommandAssets ? "ok" : "invalid"}`,
    `- selected skill assets resolved: ${claudeAdapterChecks.installerProjection.resolvesSkillAssets ? "ok" : "invalid"}`,
    `- lifecycle contract asset projection: ${claudeAdapterChecks.installerProjection.projectsLifecycleContract ? "ok" : "invalid"}`,
    `- core asset ownership preserved: ${claudeAdapterChecks.installerProjection.preservesCoreAssets ? "ok" : "invalid"}`,
    `- spec route requires Work Package Compiler: ${claudeAdapterChecks.installerProjection.requiresWorkPackageCompiler ? "ok" : "invalid"}`,
    `- skip-runtime skips hooks: ${claudeAdapterChecks.installerProjection.skipRuntimeSkipsHooks ? "ok" : "invalid"}`,
    `- settings.json hook source of truth: ${claudeAdapterChecks.installerProjection.settingsSourceOfTruth ? "ok" : "invalid"}`,
    `- managed hook replacement: ${claudeAdapterChecks.installerProjection.replacesManagedHooks ? "ok" : "invalid"}`,
    "",
    "## Documentation consistency checks",
    "",
    `- local hooks documented as default: ${claudeAdapterChecks.documentationConsistency.mentionsLocalHooksDefault ? "ok" : "missing"}`,
    `- Pattern B documented as optional: ${claudeAdapterChecks.documentationConsistency.mentionsPatternBOptional ? "ok" : "missing"}`,
    `- no raw prompt storage by default documented: ${claudeAdapterChecks.documentationConsistency.mentionsNoRawPromptDefault ? "ok" : "missing"}`,
    `- no external publication by default documented: ${claudeAdapterChecks.documentationConsistency.mentionsNoExternalPublicationDefault ? "ok" : "missing"}`,
    "",
    "## Adapter deployment governance checks",
    "",
    `- support matrix profiles: ${claudeAdapterChecks.adapterGovernance.supportMatrixProfiles ? "ok" : "missing"}`,
    `- deployment states: ${claudeAdapterChecks.adapterGovernance.deploymentStates ? "ok" : "missing"}`,
    `- profile lifecycle guidance: ${claudeAdapterChecks.adapterGovernance.profileLifecycleGuidance ? "ok" : "missing"}`,
    `- coexistence precedence: ${claudeAdapterChecks.adapterGovernance.coexistencePrecedence ? "ok" : "missing"}`,
    `- ownership approvals: ${claudeAdapterChecks.adapterGovernance.ownershipApprovals ? "ok" : "missing"}`,
    `- observability lifecycle: ${claudeAdapterChecks.adapterGovernance.observabilityLifecycle ? "ok" : "missing"}`,
    `- runtime health surface: ${claudeAdapterChecks.adapterGovernance.runtimeHealthSurface ? "ok" : "missing"}`,
    `- command attempt semantics: ${claudeAdapterChecks.adapterGovernance.commandAttemptSemantics ? "ok" : "missing"}`,
    `- metrics guardrails: ${claudeAdapterChecks.adapterGovernance.metricsGuardrails ? "ok" : "missing"}`,
    `- success and withdrawal signals: ${claudeAdapterChecks.adapterGovernance.successWithdrawalSignals ? "ok" : "missing"}`,
    "",
    "## Document path checks",
    "",
    ...pathChecks.map((check) => `- \`${check.path}\`: ${check.ok ? "ok" : "missing"} (${check.roles.join(", ")})`),
    "",
    "## Stale name scan",
    "",
    staleFindings.length > 0 ? staleFindings.map((finding) => `- \`${finding.path}\`: ${finding.phrase}`).join("\n") : "none",
    "",
    "## Auxiliary documentation audit",
    "",
    staleSkillCountFindings.length > 0
      ? `- Stale skill-count references found above: ${staleSkillCountFindings.length}.`
      : "- No stale skill-count references found.",
    "- No deleted legacy code-review adapter references found.",
    "- Review route references use one signal-independent `review-ai-quality` baseline, exact-signal additional gates, one finding inventory, and requested-only last `review-final-merge-gate` authority.",
    "- Implementation route references use Verification Contract, Implementation Contract, `controlled-implementation`, and evidence-oriented verification wording.",
    "- Operating mode routing, skill group metadata, adoption workflows, observability metrics, and operation reporting are represented as separate layers.",
    "- Project overlay, stack overlay, review context, implementation context, and task progress terminology is explicitly separated in maintained auxiliary docs.",
    "- Review and implementation context metadata distinguishes uninitialized templates from initialized or stale durable context.",
    "",
    "## Quality target",
    "",
    `- Target: ${target}.`,
    `- Rubric present: ${pathChecks.some((check) => check.path === "docs/quality-rubric.md" && check.ok) ? "yes" : "no"}`,
    "",
  ];

  return `${lines.join("\n")}`;
}

function checkReport(root, report, writeReport, skipReportCheck, errors) {
  if (skipReportCheck) {
    return;
  }

  const reportPath = resolve(root, "docs/validation-report.md");
  if (writeReport) {
    mkdirSync(resolve(root, "docs"), { recursive: true });
    writeFileSync(reportPath, report);
    return;
  }

  if (!existsSync(reportPath)) {
    fail(errors, "report", "docs/validation-report.md is missing");
    return;
  }

  const actual = readFileSync(reportPath, "utf8");
  if (actual !== report) {
    fail(errors, "report", "docs/validation-report.md is stale. Run: node scripts/validate-repo.mjs --write-report");
  }
}

function printResult(root, errors) {
  if (errors.length === 0) {
    console.log(`Repository validation passed: ${relative(process.cwd(), root) || "."}`);
    return;
  }

  console.error("Repository validation failed:");
  for (const error of errors) {
    console.error(`- [${error.section}] ${error.message}`);
  }
}

export function validateRepository(options) {
  const root = resolve(options.root ?? DEFAULT_ROOT);
  const errors = [];
  const manifest = readJson(root, "manifest.json", errors);
  const skillDirectories = listSkillDirectories(root);

  validateManifest(root, manifest, skillDirectories, errors);
  const skillGroupChecks = validateSkillGroups(manifest, errors);
  const planeChecks = validatePlaneModel(root, manifest, errors);
  const routingChecks = validateRoutingManifest(root, manifest, errors);
  validateManifestPaths(root, manifest, errors);
  validateAdapterCapabilityClaims(root, errors);
  validateClaimEvidenceStatusContract(root, manifest, errors);
  validateSkillEffectivenessOutcomeContract(root, manifest, errors);
  const skillChecks = validateSkills(root, skillDirectories, errors);
  const contextMetadataChecks = validateContextMetadata(root, errors);
  const improvementLedgerChecks = validateImprovementLedger(root, errors);
  const domainRuleLedgerChecks = validateDomainRuleLedger(root, errors);
  const claudeAdapterChecks = validateClaudeAdapterArchitecture(root, manifest, errors);
  const executionEnvelopeChecks = validateExecutionEnvelope(root, manifest, errors);
  const adapterRuntimeProfileChecks = validateAdapterRuntimeProfileContract(root, manifest, errors);
  const verificationProofPolicyChecks = validateVerificationProofPolicyContract(root, manifest, errors);
  const lifecycleArtifactChecks = validateLifecycleArtifactContract(root, manifest, errors);
  const lifecycleTraceabilityChecks = validateLifecycleTraceabilityContract(root, manifest, errors);
  validateAssetRegistryFixture(root, errors);
  validatePortfolioManagerFixture(root, errors);
  validateEvolutionLoopFixture(root, errors);
  validateCheckedPromptV2PreregistrationFixture(root, manifest, errors);
  const epicAdmissionWorkPackagePlanChecks = validateEpicAdmissionWorkPackagePlanContract(root, errors);
  const reviewSignalRegistryChecks = validateReviewSignalRegistry(root, manifest, errors);
  const portfolioCatalogChecks = validateAdaptivePortfolioCatalog(root, errors);
  const portfolioPolicyChecks = validateAdaptivePortfolioPolicy(root, errors);
  const portfolioDesignAdmissionChecks = validateAdaptivePortfolioDesignAdmission(root, errors);
  const portfolioDesignReviewChecks = validateAdaptivePortfolioDesignReview(root, errors);
  validateAskAutomationActionPins(root, errors);
  const currentSkillCount = Array.isArray(manifest?.skills) ? manifest.skills.length : null;
  const staleFindings = findStalePhrases(root, currentSkillCount, errors);
  const pathChecks = buildPathChecks(root, manifest);
  const report = buildReport({ manifest, skillDirectories, skillGroupChecks, planeChecks, routingChecks, skillChecks, contextMetadataChecks, improvementLedgerChecks, domainRuleLedgerChecks, claudeAdapterChecks, executionEnvelopeChecks, adapterRuntimeProfileChecks, verificationProofPolicyChecks, lifecycleArtifactChecks, lifecycleTraceabilityChecks, epicAdmissionWorkPackagePlanChecks, reviewSignalRegistryChecks, portfolioCatalogChecks, portfolioPolicyChecks, portfolioDesignAdmissionChecks, portfolioDesignReviewChecks, pathChecks, staleFindings });

  checkReport(root, report, options.writeReport, options.skipReportCheck, errors);

  return { errors, report };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const result = validateRepository(options);
    printResult(resolve(options.root), result.errors);
    process.exit(result.errors.length === 0 ? 0 : 1);
  } catch (error) {
    console.error(`Repository validation failed: ${error.message}`);
    process.exit(1);
  }
}
