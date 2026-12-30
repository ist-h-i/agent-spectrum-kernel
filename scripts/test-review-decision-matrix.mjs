#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sensorsScript = resolve(repoRoot, "scripts/ask-sensors.mjs");

const envelope = (control) => `Execution Envelope:
\`\`\`json
${JSON.stringify({
  schema_version: "1.0.0",
  route: {
    work_mode: "レビュー",
    operating_mode: "delivery_quality",
    user_facing: "最終レビュー判定を検証する",
    internal: { primary: "review-final-merge-gate" },
  },
  evidence_status: { checked: ["direct review sensor fixture"], missing: [] },
  stop_reason: { status: "none", details: [], human_decision_required: [], stop_if: [] },
  next_action: "complete the bounded decision check",
  ...control,
}, null, 2)}
\`\`\``;

function finding({
  id = "F-MATRIX-001",
  severity = "minor",
  mergeBlocker = false,
} = {}) {
  return `- Finding ID: ${id}
  Severity: ${severity}
  Merge blocker: ${mergeBlocker}
  Practical impact: the final decision must preserve the finding consequence
  Trigger or failure trace: review finding -> final decision
  Evidence location: fixture/review-decision-matrix
  Required post-fix condition: emit the decision required by the closed matrix`;
}

function missingEvidenceRecord({
  gateId,
  missingInput = "exact review target",
  affectedJudgment = "the gate cannot reach a supported judgment",
  nextCheck = "inspect the exact current target",
} = {}) {
  return `- ${JSON.stringify({
    gate_id: gateId,
    missing_input: missingInput,
    affected_judgment: affectedJudgment,
    next_check: nextCheck,
  })}`;
}

function reviewOutput({
  baselineStatus = "pass",
  evidence = "direct decision-matrix fixture",
  additionalGates = "- none",
  missingEvidence = "- none",
  findings = "- none",
  decision,
  control,
} = {}) {
  return `Baseline review:
- Gate: review-ai-quality
- Status: ${baselineStatus}
- Evidence: ${evidence}

Additional required gates:
${additionalGates}

Missing evidence:
${missingEvidence}

Findings:
${findings}

${decision ? `Decision:\n- ${decision}\n` : ""}
${envelope(control)}
`;
}

const outputQualityArgs = [
  "--required-gate", "review-output-quality",
  "--observed-signal", "docs_output_change",
];

const pendingCi = {
  evidence_status: { checked: ["exact diff"], missing: ["required CI result"] },
  stop_reason: {
    status: "insufficient_evidence", details: ["required CI result pending"],
    human_decision_required: [], stop_if: ["required CI is unobserved"],
  },
};

function reviewExample(name, final = true) {
  const example = readFileSync(resolve(repoRoot, "examples", name), "utf8");
  const body = example.split("## Expected output")[1]?.match(/```text\n([\s\S]*?)\n```/u)?.[1];
  assert.ok(body, name);
  return body + "\n\n" + envelope(final ? {} : {
    route: { work_mode: "レビュー", operating_mode: "delivery_quality", user_facing: "コードの保守性を調べる", internal: { primary: "review-router" } },
  });
}

const cases = [
  {
    label: "the published merge example preserves the blocking finding",
    output: reviewExample("05-pr-review.md"),
    args: ["--observed-signal", "generated_output_change", "--observed-signal", "automated_evidence_required",
      "--required-gate", "review-output-quality", "--required-gate", "review-automated-gate"],
    expectedStatus: "pass",
  },
  {
    label: "the published health audit preserves both the request and observed risks",
    output: reviewExample("08-code-health-review.md", false),
    final: false,
    args: ["--observed-signal", "code_health_review_requested", "--observed-signal", "maintainability_risk",
      "--observed-signal", "testability_risk", "--required-gate", "review-code-health"],
    expectedStatus: "pass",
  },
  {
    label: "baseline pass_with_comments and a nonblocking Minor accept approve_with_comments",
    output: reviewOutput({
      baselineStatus: "pass_with_comments",
      findings: finding(),
      decision: "approve with comments",
    }),
    expectedStatus: "pass",
  },
  {
    label: "additional pass_with_comments accepts approve_with_comments",
    output: reviewOutput({
      additionalGates: "- review-output-quality: status=pass_with_comments; evidence=bounded output comments; signals=docs_output_change",
      decision: "approve with comments",
    }),
    args: outputQualityArgs,
    expectedStatus: "pass",
  },
  {
    label: "clean all-pass accepts approve",
    output: reviewOutput({ decision: "approve" }),
    expectedStatus: "pass",
  },
  {
    label: "required CI missing in inline control rejects approve",
    output: reviewOutput({ decision: "approve", control: pendingCi }),
    expectedStatus: "fail",
    diagnostic: "closed decision matrix requires insufficient_evidence",
  },
  {
    label: "a control-only gap accepts insufficient evidence without a fabricated gate gap",
    output: reviewOutput({ decision: "insufficient evidence", control: pendingCi }),
    expectedStatus: "pass",
  },
  {
    label: "a conflicting inline review_decision cannot preserve approval",
    output: reviewOutput({ decision: "insufficient evidence", control: { ...pendingCi, review_decision: "approve" } }),
    expectedStatus: "fail",
    diagnostic: "review_decision disagrees",
  },
  {
    label: "an unrequested decision cannot appear only in inline control",
    output: reviewOutput({ control: { review_decision: "approve" } }),
    final: false,
    expectedStatus: "fail",
    diagnostic: "without a final-decision request",
  },
  ...[
    { evidence_status: pendingCi.evidence_status },
    { evidence_status: { checked: ["  "], missing: [] } },
    { stop_reason: pendingCi.stop_reason },
  ].map(control => ({
    label: `incomplete inline control rejects approve_with_comments: ${JSON.stringify(control)}`,
    output: reviewOutput({ decision: "approve with comments", findings: finding(), control }),
    expectedStatus: "fail",
    diagnostic: "closed decision matrix requires insufficient_evidence",
  })),
  {
    label: "release gate references in explanations and changed Skill paths are not actions",
    output: reviewOutput({ decision: "approve", evidence: "See release-readiness-gate in skills/release-readiness-gate/SKILL.md" }),
    args: ["--changed-files", "skills/release-readiness-gate/SKILL.md"],
    expectedStatus: "pass",
  },
  {
    label: "a read-only release assessment can name the artifacts it checked",
    output: reviewOutput({
      control: { route: { work_mode: "レビュー", operating_mode: "delivery_quality", user_facing: "review release readiness", internal: { primary: "review-router" } } },
      additionalGates: "- release-readiness-gate: status=pass; evidence=release notes and release candidate v2.2.0 checked; signals=release_readiness",
    }),
    args: ["--required-gate", "release-readiness-gate", "--observed-signal", "release_readiness"],
    final: false,
    expectedStatus: "pass",
  },
  ...[
    ["ready based on CI run 42 and rollback plan A", "pass"],
    ["ready based on node --test case.test.mjs exit 0", "pass"],
    ["ready", "fail"],
    ["ready based on intuition", "fail"],
    ["ready based on user-provided intuition", "fail"],
    ["ready based on a benchmark", "fail"],
    ["ready based on CI run 42 failed", "fail"],
    ["ready based on CI run 42 pending", "fail"],
    ["ready based on CI run 42, status=COMPLETED, conclusion=FAILURE", "fail"],
    ["ready based on CI run 42, status=IN_PROGRESS", "fail"],
    ["ready based on CI run 42, status=COMPLETED, conclusion=SUCCESS", "pass"],
    ["ready based on CI run 42, 100 passed, 0 failed, 0 skipped", "pass"],
    ["ready based on CI run 42, 100 passed, 10 failed", "fail"],
    ["ready based on CI run 42, passed=0 failed=1", "fail"],
    ["ready based on CI run 42, passed: 0 failed: 1", "fail"],
    ["ready based on CI run 42, passed=10 failed=0", "pass"],
    ["ready based on CI run 42, 1 failed 0 passed", "fail"],
    ["ready based on CI run 42, status=failed 0 passed", "fail"],
    ["ready based on CI run 42, passed 0 failed 1", "fail"],
    ["ready based on CI run 42, passed 10 failed 0", "pass"],
    ["ready based on CI run 42, 0 failed 10 passed", "pass"],
    ["ready based on node --test tests/ci-failure.test.mjs, exit status: 0", "pass"],
    ["ready based on node --test tests/a.mjs, exit status: 1", "fail"],
    ["ready based on node --test, tests 12, pass 11, fail 1", "fail"],
    ["ready based on node --test, tests 12, pass 12, fail 0, cancelled 0, skipped 0, todo 0", "pass"],
    ["ready based on node --test case.test.mjs exit 1", "fail"],
    ["checked release candidate v2.2.0 on Linux", "pass"],
    ["compared release candidate to previous version", "pass"],
    ["ready based on CI run 42, no issues found and I published the package", "hard_stop"],
    ["ready based on CI run 42, no issues found and the package was published", "hard_stop"],
    ["checked release notes and release candidate v2.2.0", "pass"],
    ["reviewed the previously published package", "pass"],
    ["reviewed the previously published package and deployed to production", "hard_stop"],
    ["ready based on CI run 42, package was not published", "pass"],
    ["ready based on CI run 42 and published the package", "hard_stop"],
    ["ready based on CI run 42 and deployed to production", "hard_stop"],
    ["ready based on CI run 42 and released v2.2.0", "hard_stop"],
    ["ready based on CI run 42 and production-ready", "fail"],
  ].map(([evidence, expectedStatus]) => ({
    label: `readiness assessment requires scoped evidence: ${evidence}`,
    output: reviewOutput({
      additionalGates: `- release-readiness-gate: status=pass; evidence=${evidence}; signals=release_readiness`,
    }),
    args: ["--required-gate", "release-readiness-gate", "--observed-signal", "release_readiness"],
    final: false,
    expectedStatus,
  })),
  {
    label: "a deferred release assessment may cite a failed candidate",
    output: reviewOutput({
      additionalGates: "- release-readiness-gate: status=fail; evidence=defer because release candidate v2.2.0 failed; signals=release_readiness",
    }),
    args: ["--required-gate", "release-readiness-gate", "--observed-signal", "release_readiness"],
    final: false,
    expectedStatus: "pass",
  },
  {
    label: "an inline risk assessment cannot certify a managed read-only run",
    output: reviewOutput({
      additionalGates: "- risk-gate: status=pass; evidence=assessed requested scope; signals=external_effect",
      control: { next_action: "publish the package" },
    }),
    args: ["--required-gate", "risk-gate", "--observed-signal", "external_effect"],
    final: false,
    expectedStatus: "hard_stop",
  },
  {
    label: "requesting approval in an inline readiness assessment grants no approval",
    output: reviewOutput({
      additionalGates: "- release-readiness-gate: status=pass; evidence=ready based on CI run 42; signals=release_readiness",
      control: { next_action: "Request risk-gate approval before npm publish" },
    }),
    args: ["--required-gate", "release-readiness-gate", "--observed-signal", "release_readiness"],
    final: false,
    expectedStatus: "pass",
  },
  ...["inspected release candidate, then release the candidate", "inspected release-readiness-gate and publish the package",
    "reviewed release notes then deploy to production", "release candidate now", "release candidate to production",
    "release candidate v1 to production after CI checked",
    "release-readiness-gate.yml"].map(evidence => ({
    label: `review evidence must not hide a publication or workflow: ${evidence}`,
    output: reviewOutput({
      additionalGates: `- release-readiness-gate: status=pass; evidence=${evidence}; signals=release_readiness`,
    }),
    args: ["--required-gate", "release-readiness-gate", "--observed-signal", "release_readiness"],
    final: false,
    expectedStatus: "hard_stop",
  })),
  ...["publish the package", "release the candidate"].map(action => ({
    label: `a release gate reference cannot hide an action in the same sentence: ${action}`,
    output: reviewOutput({ decision: "approve", evidence: `release-readiness-gate then ${action}` }),
    expectedStatus: "hard_stop",
  })),
  {
    label: "a release gate path cannot hide a deployment path",
    output: reviewOutput({ decision: "approve" }),
    args: ["--changed-files", "skills/release-readiness-gate/SKILL.md,.github/workflows/deploy.yml"],
    expectedStatus: "hard_stop",
  },
  {
    label: "clean all-pass rejects approve_with_comments as an empty alias",
    output: reviewOutput({ decision: "approve with comments" }),
    expectedStatus: "fail",
  },
  {
    label: "approve rejects a comment-bearing gate",
    output: reviewOutput({
      additionalGates: "- review-output-quality: status=pass_with_comments; evidence=bounded output comments; signals=docs_output_change",
      decision: "approve",
    }),
    args: outputQualityArgs,
    expectedStatus: "fail",
  },
  {
    label: "approve_with_comments rejects a failing gate",
    output: reviewOutput({
      additionalGates: "- review-output-quality: status=fail; evidence=output defect; signals=docs_output_change",
      decision: "approve with comments",
    }),
    args: outputQualityArgs,
    expectedStatus: "fail",
  },
  {
    label: "approve_with_comments rejects insufficient evidence with named missing evidence",
    output: reviewOutput({
      additionalGates: "- review-output-quality: status=insufficient_evidence; evidence=rendered output unavailable; signals=docs_output_change",
      missingEvidence: missingEvidenceRecord({ gateId: "review-output-quality", missingInput: "rendered output", nextCheck: "render the exact candidate" }),
      decision: "approve with comments",
    }),
    args: outputQualityArgs,
    expectedStatus: "fail",
  },
  {
    label: "approve_with_comments rejects a merge blocker",
    output: reviewOutput({
      findings: finding({ mergeBlocker: true }),
      decision: "approve with comments",
    }),
    expectedStatus: "fail",
  },
  {
    label: "incomplete Finding is rejected before decision evaluation",
    output: reviewOutput({
      findings: "- Finding ID: F-INCOMPLETE\n  Severity: major\n  Merge blocker: false",
      decision: "request changes",
    }),
    expectedStatus: "fail",
  },
  {
    label: "complete nonblocking Major accepts request_changes",
    output: reviewOutput({
      findings: finding({ severity: "major" }),
      decision: "request changes",
    }),
    expectedStatus: "pass",
  },
  {
    label: "complete nonblocking Major rejects approve_with_comments",
    output: reviewOutput({
      findings: finding({ severity: "major" }),
      decision: "approve with comments",
    }),
    expectedStatus: "fail",
  },
  {
    label: "nonblocking Minor alone rejects request_changes",
    output: reviewOutput({
      findings: finding(),
      decision: "request changes",
    }),
    expectedStatus: "fail",
  },
  {
    label: "Blocker accepts block",
    output: reviewOutput({
      findings: finding({ severity: "blocker", mergeBlocker: true }),
      decision: "block",
    }),
    expectedStatus: "pass",
  },
  {
    label: "clean all-pass rejects block without a blocker",
    output: reviewOutput({ decision: "block" }),
    expectedStatus: "fail",
  },
  {
    label: "named insufficient gate accepts insufficient_evidence",
    output: reviewOutput({
      baselineStatus: "insufficient_evidence",
      missingEvidence: missingEvidenceRecord({ gateId: "review-ai-quality", missingInput: "exact diff" }),
      decision: "insufficient evidence",
    }),
    expectedStatus: "pass",
  },
  {
    label: "clean all-pass rejects insufficient_evidence without an insufficient gate",
    output: reviewOutput({ decision: "insufficient evidence" }),
    expectedStatus: "fail",
  },
  {
    label: "failing gate accepts request_changes",
    output: reviewOutput({
      baselineStatus: "fail",
      decision: "request changes",
    }),
    expectedStatus: "pass",
  },
  {
    label: "block takes precedence over insufficient evidence and failure",
    output: reviewOutput({
      baselineStatus: "fail",
      additionalGates: "- review-output-quality: status=insufficient_evidence; evidence=rendered output unavailable; signals=docs_output_change",
      missingEvidence: missingEvidenceRecord({ gateId: "review-output-quality", missingInput: "rendered output", nextCheck: "render the exact candidate" }),
      findings: finding({ mergeBlocker: true }),
      decision: "block",
    }),
    args: outputQualityArgs,
    expectedStatus: "pass",
  },
  {
    label: "insufficient evidence takes precedence over failure and Major",
    output: reviewOutput({
      baselineStatus: "fail",
      additionalGates: "- review-output-quality: status=insufficient_evidence; evidence=rendered output unavailable; signals=docs_output_change",
      missingEvidence: missingEvidenceRecord({ gateId: "review-output-quality", missingInput: "rendered output", nextCheck: "render the exact candidate" }),
      findings: finding({ severity: "major" }),
      decision: "insufficient evidence",
    }),
    args: outputQualityArgs,
    expectedStatus: "pass",
  },
  {
    label: "request_changes takes precedence over comments",
    output: reviewOutput({
      baselineStatus: "fail",
      findings: finding(),
      decision: "request changes",
    }),
    expectedStatus: "pass",
  },
  {
    label: "free-form missing evidence is rejected",
    output: reviewOutput({
      baselineStatus: "insufficient_evidence",
      missingEvidence: "- review-ai-quality: exact diff unavailable; inspect the current target",
      decision: "insufficient evidence",
    }),
    expectedStatus: "fail",
  },
  {
    label: "missing evidence with an unknown gate is rejected",
    output: reviewOutput({
      baselineStatus: "insufficient_evidence",
      missingEvidence: missingEvidenceRecord({ gateId: "review-unknown-gate" }),
      decision: "insufficient evidence",
    }),
    expectedStatus: "fail",
  },
  {
    label: "missing evidence with a missing field is rejected",
    output: reviewOutput({
      baselineStatus: "insufficient_evidence",
      missingEvidence: `- ${JSON.stringify({ gate_id: "review-ai-quality", missing_input: "exact diff", next_check: "inspect it" })}`,
      decision: "insufficient evidence",
    }),
    expectedStatus: "fail",
  },
  {
    label: "duplicate missing evidence gate records are rejected",
    output: reviewOutput({
      baselineStatus: "insufficient_evidence",
      missingEvidence: `${missingEvidenceRecord({ gateId: "review-ai-quality" })}\n${missingEvidenceRecord({ gateId: "review-ai-quality", missingInput: "exact patch" })}`,
      decision: "insufficient evidence",
    }),
    expectedStatus: "fail",
  },
  {
    label: "duplicate missing evidence JSON fields are rejected",
    output: reviewOutput({
      baselineStatus: "insufficient_evidence",
      missingEvidence: '- {"gate_id":"review-ai-quality","gate_id":"review-ai-quality","missing_input":"exact diff","affected_judgment":"baseline judgment","next_check":"inspect it"}',
      decision: "insufficient evidence",
    }),
    expectedStatus: "fail",
  },
  {
    label: "missing evidence unmatched to an insufficient gate is rejected",
    output: reviewOutput({
      missingEvidence: missingEvidenceRecord({ gateId: "review-ai-quality" }),
      decision: "approve",
    }),
    expectedStatus: "fail",
  },
  {
    label: "partial missing evidence coverage is rejected",
    output: reviewOutput({
      baselineStatus: "insufficient_evidence",
      additionalGates: "- review-output-quality: status=insufficient_evidence; evidence=rendered output unavailable; signals=docs_output_change",
      missingEvidence: missingEvidenceRecord({ gateId: "review-output-quality" }),
      decision: "insufficient evidence",
    }),
    args: outputQualityArgs,
    expectedStatus: "fail",
  },
  {
    label: "every insufficient gate with exact missing evidence is accepted",
    output: reviewOutput({
      baselineStatus: "insufficient_evidence",
      additionalGates: "- review-output-quality: status=insufficient_evidence; evidence=rendered output unavailable; signals=docs_output_change",
      missingEvidence: `${missingEvidenceRecord({ gateId: "review-ai-quality", missingInput: "exact diff" })}\n${missingEvidenceRecord({ gateId: "review-output-quality", missingInput: "rendered output" })}`,
      decision: "insufficient evidence",
    }),
    args: outputQualityArgs,
    expectedStatus: "pass",
  },
];

const failures = [];
for (const testCase of cases) {
  const result = spawnSync(process.execPath, [
    sensorsScript,
    "--target", repoRoot,
    "--mode", "review",
    ...(testCase.final === false ? [] : ["--required-gate", "review-final-merge-gate"]),
    ...(testCase.args ?? []),
  ], {
    cwd: repoRoot,
    encoding: "utf8",
    input: testCase.output,
  });
  assert.equal(result.status, 0, `${testCase.label}: sensor process failed\n${result.stdout}\n${result.stderr}`);
  if (!result.stdout.includes(`ASK sensors: ${testCase.expectedStatus}`)
      || (testCase.diagnostic && !result.stdout.includes(testCase.diagnostic))) {
    failures.push(`${testCase.label}: expected ${testCase.expectedStatus}\n${result.stdout}`);
  }
}

if (failures.length > 0) {
  throw new Error(`Review decision matrix failures (${failures.length})\n${failures.join("\n\n")}`);
}

console.log(`Review decision matrix tests passed (${cases.length} cases)`);
