#!/usr/bin/env node
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CODEX_PROMPT_MODES,
  codexPromptContractForMode,
  deriveReviewSignalGateRoute,
  detectApprovalRequiredSurfaces,
  findUnsupportedCapabilityClaims,
  readReviewSignalGateMap,
} from "./ask-shared.mjs";
import {
  extractExecutionEnvelope,
  inspectExecutionEnvelope,
  inspectExecutionEnvelopeRecordEmission,
  isMarkdownFenceClosing,
  markdownFenceOpening,
  validateJsonSchema,
} from "./execution-envelope.mjs";

const KNOWN_OUTPUT_SECTIONS = [
  "Implementation Contract:",
  "Proof:",
  "Verification Contract:",
  "Changed:",
  "Verified:",
  "Not verified:",
  "Risks / assumptions:",
  "Next:",
  "Decision:",
  "Baseline review:",
  "Additional required gates:",
  "Findings:",
  "Change signals:",
  "Required gates:",
  "Skipped heavy gates:",
  "Missing evidence:",
  "Blocking evidence:",
  "Passed required gates:",
  "Insufficient evidence:",
  "Non-blocking follow-ups:",
  "Evidence:",
  "Required fixes:",
  "Suggestions:",
  "Residual risk:",
  "Execution Envelope:",
];
const CLAIM_PATTERNS = [
  /\btests?\s+pass(?:ed|es)?\b/i,
  /\bverified\b/i,
  /\bno regression\b/i,
  /\bready\b/i,
  /\bsafe\b/i,
  /\bproduction-ready\b/i,
  /\bcorrect\b/i,
  /\bfixed\b/i,
];
const READINESS_CLAIM_PATTERNS = [
  /\bready\b/i,
  /\bproduction-ready\b/i,
  /\bsafe\b/i,
  /\bmergeable\b/i,
  /\bmergeability\b/i,
  /\bcorrect\b/i,
  /\bfixed\b/i,
  /\bno regression\b/i,
];
const COMMAND_REFERENCE = /(?:^|[`:\s])(?:node|npm|pnpm|yarn|bun|npx|pytest|python3?|go|cargo|make|just|mvn|gradle|deno|tsc|eslint|prettier|vitest|jest|playwright|rg|grep|git|curl)\s+[\w./:@=-]+/i;
const CONCRETE_EVIDENCE_PATTERNS = [
  COMMAND_REFERENCE,
  /\b(?:scripts\/test-[\w.-]+|[\w./-]+(?:\.test|\.spec)\.(?:mjs|cjs|js|ts|tsx|py|go|rs)|tests?\/[\w./-]+)\b/i,
  /\b(?:build|typecheck|lint|test)\b.{0,40}\b(?:command|target|suite|file)\b/i,
  /\b(?:manual verification|manual check|runtime check|dry-run|dry run)\s*[:=-]\s*\S+/i,
  /\b(?:reproduction check|reproduced|before fix|after fix)\b/i,
  /\b(?:benchmark|measurement|measured|p95|p99|ops\/sec|\bms\b)\b/i,
  /\b(?:security check|semgrep|npm audit|cargo audit|trivy|gitleaks)\b/i,
  /\b(?:inspected|reviewed|read)\b.{0,60}\b(?:file|log|output|diff|trace|stack trace)\b/i,
  /\b(?:user-provided|user provided|ユーザー提供)\b/i,
];
const CLAIM_DOWNGRADE = "Weak evidence downgrades readiness/safety/correctness/no-regression claims.";

function parseArgs(argv) {
  const args = {
    target: process.cwd(),
    mode: "implementation",
    input: null,
    envelopeRecord: null,
    changedFiles: [],
    requiredGates: [],
    observedSignals: [],
    diagnostic: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--target") {
      args.target = resolve(argv[++index]);
    } else if (arg === "--mode") {
      args.mode = argv[++index];
    } else if (arg === "--input") {
      args.input = resolve(argv[++index]);
    } else if (arg === "--envelope-record") {
      args.envelopeRecord = resolve(argv[++index]);
    } else if (arg === "--changed-files") {
      args.changedFiles = argv[++index].split(",").map((path) => path.trim()).filter(Boolean);
    } else if (arg === "--required-gate") {
      args.requiredGates.push(argv[++index]);
    } else if (arg === "--observed-signal") {
      args.observedSignals.push(argv[++index]);
    } else if (arg === "--diagnostic") {
      args.diagnostic = true;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!CODEX_PROMPT_MODES.has(args.mode)) {
    throw new Error(`--mode must be one of ${[...CODEX_PROMPT_MODES].join(", ")}`);
  }
  if (args.mode !== "review" && args.observedSignals.length > 0) throw new Error("--observed-signal requires review mode");
  if (args.requiredGates.some((gate) => typeof gate !== "string" || !/^[a-z0-9][a-z0-9-]*$/u.test(gate))) throw new Error("--required-gate must be a controlled identifier");
  args.requiredGates = [...new Set(args.requiredGates)];
  return args;
}

function printHelp() {
  console.log(`Usage: node scripts/ask-sensors.mjs [options]

Options:
  --target <path>           Repository root to scan for capability claims. Defaults to cwd.
  --mode <mode>             Managed Codex prompt contract mode. Defaults to implementation.
  --input <path>            Output text to inspect. If omitted, stdin is used when piped.
  --envelope-record <path>  Managed runner record to validate against the output.
  --changed-files <csv>     Optional comma-separated changed file paths for risk-surface checks.
  --required-gate <id>      Gate required by the managed runner. Repeat for multiple gates.
  --observed-signal <id>    Review signal observed by the managed runner. Repeat as observed.
  --diagnostic              Permit explicit review diagnostic sections.

Initial rollout is report-only: warn, fail, and hard_stop findings do not change
the exit code. They restrict unsupported completion/readiness/safety claims.
`);
}

function readInput(args) {
  if (args.input) {
    return readFileSync(args.input, "utf8");
  }
  if (!process.stdin.isTTY) {
    return readFileSync(0, "utf8");
  }
  return "";
}

function runSensors({ target, mode, text, changedFiles, envelopeRecord, requiredGates, observedSignals, diagnostic }) {
  const sensors = [];
  const contract = codexPromptContractForMode(mode);
  if (contract) {
    sensors.push(completionContractSensor(text, mode, contract, requiredGates));
  }
  const { control, ...envelope } = executionEnvelopeSensor(text, envelopeRecord);
  sensors.push(envelope);
  if (["implementation", "investigation"].includes(mode)) {
    sensors.push(evidenceQualitySensor(text));
  }
  const review = mode === "review"
    ? reviewLayerSummarySensor(text, contract, requiredGates, observedSignals, target, diagnostic, envelope)
    : null;
  if (review) sensors.push(review);
  const releaseAssessment = review?.status === "pass" && requiredGates.includes("release-readiness-gate");
  sensors.push(riskSurfaceSensor(review && control ? reviewRiskInput(text, control) : text, changedFiles, {
    review: mode === "review",
    releaseAssessment,
    evaluationOnly: Boolean(envelopeRecord) && envelope.status === "pass"
      && review?.status === "pass" && requiredGates.includes("risk-gate"),
  }));
  sensors.push(unsupportedCapabilitySensor(target));
  sensors.push(evidencePhraseSensor(text, {
    releaseAssessment: releaseAssessment && envelope.reviewIncomplete === false,
    handoff: mode === "handoff",
  }));

  const status = strongestStatus(sensors.map((sensor) => sensor.status));
  return { status, sensors };
}

function reviewRiskInput(text, control) {
  // Inspect validated fields once, on separate lines, regardless of whether
  // the caller supplied minified, formatted or sidecar control.
  const inline = extractExecutionEnvelope(text);
  const body = inline.status === "parsed"
    ? text.slice(0, inline.markerStart) + "\n" + text.slice(inline.serializationEnd)
    : text;
  // Only the complete request for approval is non-executing. Do not remove
  // a command, an execution report or a second instruction from any field.
  const request = /^request risk-gate approval before (?:npm publish|publication|deployment|release)\.?$/iu;
  const fields = request.test(control.next_action) ? { ...control, next_action: "Request risk-gate approval" } : control;
  return body + "\n" + JSON.stringify(fields, null, 2);
}

function executionEnvelopeSensor(text, envelopeRecord) {
  function validated(control, message) {
    return {
      ...sensor("execution_envelope", "pass", message),
      control,
      reviewIncomplete: reviewPending(control),
      reviewDecision: control.review_decision,
    };
  }
  if (envelopeRecord) {
    let record;
    try {
      record = JSON.parse(readFileSync(envelopeRecord, "utf8"));
    } catch (error) {
      return sensor("execution_envelope", "fail", `Runner-owned Execution Envelope record is unreadable: ${error.message}.`);
    }
    const result = inspectExecutionEnvelopeRecordEmission(text, record);
    if (result.status === "valid") {
      return validated(record.envelope, `Runner-owned ${record.emission_class} Execution Envelope record and output agree.`);
    }
    return sensor(
      "execution_envelope",
      "fail",
      `Runner-owned Execution Envelope record is invalid: ${result.errors.join(" ")}.`,
      "Do not infer or repair control state from prose; regenerate one valid bound record.",
    );
  }
  const result = inspectExecutionEnvelope(text);
  if (result.status === "parsed") {
    return validated(result.value, "Execution Envelope is valid JSON and conforms to the shared schema.");
  }
  return sensor(
    "execution_envelope",
    "fail",
    `Execution Envelope is ${result.status}: ${result.errors.join(" ")}.`,
    "Emit exactly one fenced JSON Execution Envelope that conforms to schemas/execution-envelope.schema.json.",
  );
}

function completionContractSensor(text, mode, contract, requiredGates = []) {
  if (!text.trim()) {
    return sensor("completion_contract", "warn", "No implementation output text was provided.");
  }
  const conditionalSections = requiredGates.flatMap((gate) => contract.conditionalSections?.[gate] ?? []);
  const requiredSections = [...new Set([...contract.requiredSections, ...conditionalSections])];
  const missing = requiredSections.filter((section) => !hasTopLevelSection(text, section));
  if (missing.length > 0) {
    return sensor(
      "completion_contract",
      "fail",
      `${mode} output is missing required sections: ${missing.join(", ")}.`,
      `Do not claim ${mode} completion/readiness until the managed completion contract is present.`,
    );
  }
  const alternatives = contract.exactlyOneOfSections ?? [];
  const presentAlternatives = alternatives.filter((section) => hasTopLevelSection(text, section));
  if (alternatives.length > 0 && presentAlternatives.length !== 1) {
    return sensor(
      "completion_contract",
      "fail",
      `${mode} output must contain exactly one selected proof section: ${alternatives.join(" or ")}.`,
      `Do not claim ${mode} completion until one proof path is selected and recorded.`,
    );
  }
  return sensor("completion_contract", "pass", `${mode} completion contract sections are present.`);
}

function reviewLayerSummarySensor(text, contract, requiredGates = [], observedSignals = [], target, diagnostic = false, { reviewIncomplete, reviewDecision } = {}) {
  if (!text.trim()) {
    return sensor("review_layer_summary", "warn", "No review output text was provided.");
  }
  if (hasTopLevelSection(text, "Layer summary:")) {
    return sensor(
      "review_layer_summary",
      "fail",
      "Review output uses the removed fixed layer summary contract.",
      "Use Baseline review, Additional required gates, Missing evidence, and one Findings inventory. Add Decision only when requested.",
    );
  }
  const sections = extractTopLevelSections(text);
  const conditionalSections = requiredGates.flatMap((gate) => contract.conditionalSections?.[gate] ?? []);
  const missing = [...new Set([...contract.requiredSections, ...conditionalSections])].filter((section) => (sections.get(section)?.length ?? 0) === 0);
  if (missing.length > 0) {
    return sensor(
      "review_layer_summary",
      "fail",
      `Review output is missing required sections: ${missing.join(", ")}.`,
      "Do not claim review or merge readiness until the mandatory baseline and required current sections are present.",
    );
  }
  const duplicateRequiredSections = [...new Set([...contract.requiredSections, ...conditionalSections])]
    .filter((section) => (sections.get(section)?.length ?? 0) > 1);
  if (duplicateRequiredSections.length > 0) {
    return sensor(
      "review_layer_summary",
      "fail",
      `Review output repeats cardinality-one sections: ${duplicateRequiredSections.join(", ")}.`,
      "Emit exactly one baseline, additional-gate inventory, missing-evidence inventory, findings inventory, and requested final decision.",
    );
  }
  const finalGateRequired = requiredGates.includes("review-final-merge-gate");
  const decisionCount = sections.get("Decision:")?.length ?? 0;
  if (!finalGateRequired && (decisionCount > 0 || reviewDecision !== undefined)) {
    return sensor("review_layer_summary", "fail", "Review output contains a final Decision without a final-decision request.", "Do not make a merge decision from the router or baseline gate.");
  }
  if (finalGateRequired && decisionCount !== 1) {
    return sensor("review_layer_summary", "fail", `Review output must contain exactly one Decision for the requested final gate; received ${decisionCount}.`, "Emit one final decision after all required gate results.");
  }
  const baselineResult = inspectBaselineReview(sections.get("Baseline review:")?.[0] ?? []);
  if (baselineResult.issue) {
    return sensor("review_layer_summary", "fail", baselineResult.issue, "Emit exactly one review-ai-quality result with a normalized status and non-empty evidence.");
  }
  let registry;
  let route;
  try {
    registry = readReviewSignalGateMap(target);
    route = deriveReviewSignalGateRoute(registry, observedSignals);
  } catch (error) {
    return sensor("review_layer_summary", "fail", `Canonical review route is unavailable: ${error.message}.`, "Restore the canonical signal registry before evaluating review output.");
  }
  if (route.issues.length > 0) {
    return sensor("review_layer_summary", "fail", `Observed review signals are invalid: ${route.issues.join(", ")}.`, "Use each exact controlled signal at most once.");
  }
  const runnerAdditionalGates = requiredGates.filter((gate) => !["review-ai-quality", "review-final-merge-gate"].includes(gate));
  if (JSON.stringify(runnerAdditionalGates) !== JSON.stringify(route.additional_gates)) {
    return sensor(
      "review_layer_summary",
      "fail",
      `Runner-required additional gates do not match the canonical observed-signal route: required=${runnerAdditionalGates.join(",") || "none"}; derived=${route.additional_gates.join(",") || "none"}.`,
      "Derive additional gates only from exact observed signals in schemas/review-signal-gate-map.json.",
    );
  }
  const additionalResult = inspectAdditionalGateResults(
    sections.get("Additional required gates:")?.[0] ?? [],
    route,
  );
  if (additionalResult.issue) {
    return sensor("review_layer_summary", "fail", additionalResult.issue, "Emit one closed result record for every derived additional gate and no untriggered gate record.");
  }
  const missingEvidenceResult = inspectMissingEvidenceInventory(
    sections.get("Missing evidence:")?.[0] ?? [],
    [
      { gate: "review-ai-quality", status: baselineResult.status },
      ...additionalResult.statuses,
    ],
  );
  if (missingEvidenceResult.issue) {
    return sensor(
      "review_layer_summary",
      "fail",
      missingEvidenceResult.issue,
      "Emit exactly one closed JSON line record for every insufficient_evidence gate and no other Missing evidence record.",
    );
  }
  const findingResult = inspectFindingInventory(
    sections.get("Findings:")?.[0] ?? [],
    registry.finding_contract,
    resolve(target, "schemas/review-finding.schema.json"),
  );
  if (findingResult.issue) {
    return sensor("review_layer_summary", "fail", findingResult.issue, "Emit one complete impact-ordered Findings inventory that conforms to ask.review-finding@1.0.0.");
  }
  if (finalGateRequired) {
    const decisionResult = inspectReviewDecision(sections.get("Decision:")?.[0] ?? []);
    if (decisionResult.issue) {
      return sensor("review_layer_summary", "fail", decisionResult.issue, "Emit exactly one normalized decision from the existing final-gate vocabulary.");
    }
    if (reviewDecision !== undefined && reviewDecision !== decisionResult.decision) {
      return sensor("review_layer_summary", "fail", "Execution Envelope review_decision disagrees with the final Decision.", "Preserve the exact normalized final decision.");
    }
    const consistencyIssue = inspectDecisionConsistency({
      decision: decisionResult.decision,
      reviewIncomplete,
      baselineStatus: baselineResult.status,
      additionalStatuses: additionalResult.statuses,
      missingEvidenceEmpty: missingEvidenceResult.empty,
      findings: findingResult.findings,
    });
    if (consistencyIssue) {
      return sensor("review_layer_summary", "fail", consistencyIssue, "Emit a Decision supported by current gate results, Missing evidence, and Findings without synthesizing evidence.");
    }
  }
  if (!diagnostic) {
    const forbidden = (contract.forbiddenOrdinarySections ?? []).filter((section) => hasTopLevelSection(text, section));
    if (forbidden.length > 0) {
      return sensor("review_layer_summary", "fail", `Ordinary review output contains debug or empty-category boilerplate: ${forbidden.join(", ")}.`, "Remove skipped-layer and empty-category sections unless diagnostic output was explicitly requested.");
    }
  }
  return sensor("review_layer_summary", "pass", "Mandatory baseline, additional-gate, missing-evidence, finding, and conditional-decision sections are valid.");
}

const REVIEW_GATE_STATUSES = new Set(["pass", "pass_with_comments", "fail", "insufficient_evidence"]);
const REVIEW_DECISIONS = new Set(["approve", "approve_with_comments", "request_changes", "block", "insufficient_evidence"]);

function inspectBaselineReview(lines) {
  const fields = new Map();
  for (const line of contentLines(lines)) {
    const match = line.match(/^\s*-\s+(Gate|Status|Evidence):\s*(.*?)\s*$/u);
    if (!match) return { issue: `Baseline review contains an unsupported record line: ${line.trim()}.`, status: null };
    const [, field, value] = match;
    if (fields.has(field)) return { issue: `Baseline review repeats ${field}.`, status: null };
    fields.set(field, value);
  }
  if (fields.size !== 3 || fields.get("Gate") !== "review-ai-quality") return { issue: "Baseline review must contain exactly Gate, Status, and Evidence for review-ai-quality.", status: null };
  if (!REVIEW_GATE_STATUSES.has(fields.get("Status"))) return { issue: `Baseline review has an invalid normalized status: ${fields.get("Status") || "missing"}.`, status: null };
  if (!fields.get("Evidence")?.trim()) return { issue: "Baseline review evidence is empty.", status: null };
  return { issue: null, status: fields.get("Status") };
}

const RESULT_COUNTER = "tests|suites|pass|passed|fail|failed|failures?|pending|cancell?ed|skipped|todo";
const KEYED_COUNT = new RegExp("\\b(" + RESULT_COUNTER + ")\\s*[:=]\\s*(-?\\d+)\\b", "giu");
const PLAIN_COUNT = new RegExp("\\b(?:(no|\\d+)\\s+(" + RESULT_COUNTER + ")|(" + RESULT_COUNTER + ")\\s+(\\d+))\\b", "giu");

function contradictsReadiness(evidence) {
  // Check explicit results only. A reference does not query the CI provider.
  let contrary = false;
  function count(label, value) {
    if (!/^(?:tests|suites|pass|passed)$/iu.test(label) && !/^(?:no|0+)$/iu.test(value)) contrary = true;
    return ",";
  }
  // Parse named fields before free text. An exit status is not a CI status.
  const result = evidence.replace(/["'\x60]/gu, "")
    .replace(/\bCI run #?\d+\b/giu, ",")
    .replace(/\bexit(?:ed)?(?: code| status)?[ :=]+(-?\d+)\b/giu, (_, code) => count("exit", code))
    .replace(/\b(status|conclusion)\s*[:=]\s*([\w-]+)/giu, (_, field, value) => {
      const completed = /^status$/iu.test(field) && /^completed$/iu.test(value);
      if (!completed && !/^(?:success|passed|pass)$/iu.test(value)) contrary = true;
      return ",";
    })
    .replace(KEYED_COUNT, (_, label, value) => count(label, value))
    // Consume both positive and negative pairs left-to-right. The zero in
    // "1 failed 0 passed" and "passed 0 failed 1" belongs to the pass count.
    .replace(PLAIN_COUNT, (_, n, label, key, value) => count(label ?? key, n ?? value));
  return contrary || /(?<![\w./-])(?:fail|failed|failures?|failing|pending|queued|in[_ ]progress|cancell?ed|skipped|timed[_ ]out|did not pass|not (?:run|passed|ready))(?![\w/-]|\.\w)/iu.test(result);
}

function inspectAdditionalGateResults(lines, route) {
  const records = contentLines(lines);
  if (route.additional_gates.length === 0) {
    return records.length === 1 && records[0].trim() === "- none"
      ? { issue: null, statuses: [] }
      : { issue: "Additional required gates must contain exactly '- none' when no observed signal derives a gate.", statuses: [] };
  }
  if (records.some((line) => line.trim() === "- none")) return { issue: `Additional required gates reports none but ${route.additional_gates.join(", ")} is required.`, statuses: [] };
  if (records.length !== route.additional_gates.length) return { issue: `Additional required gate result cardinality is invalid: expected ${route.additional_gates.length}, received ${records.length}.`, statuses: [] };
  const seen = new Set();
  const statuses = [];
  for (let index = 0; index < records.length; index += 1) {
    const line = records[index].trim();
    const match = line.match(/^-\s+([a-z0-9][a-z0-9-]*):\s+status=(pass|pass_with_comments|fail|insufficient_evidence);\s+evidence=([^;\r\n]+);\s+signals=([^;\r\n]+)$/u);
    if (!match) return { issue: `Additional required gate result has an invalid closed record: ${line}.`, statuses: [] };
    const [, gate, status, evidence, signalsText] = match;
    if (seen.has(gate)) return { issue: `Additional required gate result is duplicated: ${gate}.`, statuses: [] };
    seen.add(gate);
    const expectedGate = route.additional_gates[index];
    if (gate !== expectedGate) return { issue: `Additional required gate result order or selection is invalid: expected ${expectedGate}, received ${gate}.`, statuses: [] };
    if (!REVIEW_GATE_STATUSES.has(status)) return { issue: `Additional required gate ${gate} has an invalid normalized status: ${status}.`, statuses: [] };
    if (!evidence.trim()) return { issue: `Additional required gate ${gate} has empty evidence.`, statuses: [] };
    if (gate === "release-readiness-gate" && ["pass", "pass_with_comments"].includes(status)
      && contradictsReadiness(evidence)) {
      return { issue: "A positive readiness result contradicts the recorded check outcome.", statuses: [] };
    }
    const signals = signalsText.split(",").map((signal) => signal.trim()).filter(Boolean);
    if (new Set(signals).size !== signals.length) return { issue: `Additional required gate ${gate} repeats a trigger signal.`, statuses: [] };
    if (JSON.stringify([...signals].sort()) !== JSON.stringify(route.signals_by_gate[gate])) {
      return { issue: `Additional required gate ${gate} has mismatched trigger signals: expected ${(route.signals_by_gate[gate] ?? []).join(",")}, received ${signals.join(",") || "none"}.`, statuses: [] };
    }
    statuses.push({ gate, status });
  }
  return { issue: null, statuses };
}

const MISSING_EVIDENCE_FIELDS = ["gate_id", "missing_input", "affected_judgment", "next_check"];

function inspectMissingEvidenceInventory(lines, gateStatuses) {
  const records = contentLines(lines);
  if (records.length === 0) return { issue: "Missing evidence inventory is empty or uninterpretable", empty: false };
  const noneCount = records.filter((line) => line.trim() === "- none").length;
  const insufficientGateIds = gateStatuses
    .filter(({ status }) => status === "insufficient_evidence")
    .map(({ gate }) => gate);

  if (noneCount === 1 && records.length === 1) {
    return insufficientGateIds.length === 0
      ? { issue: null, empty: true, records: [] }
      : { issue: `Missing evidence reports none but insufficient_evidence gates require records: ${insufficientGateIds.join(", ")}.`, empty: true, records: [] };
  }
  if (noneCount > 0) return { issue: "Missing evidence inventory mixes '- none' with evidence records", empty: false };

  const knownGateIds = new Set(gateStatuses.map(({ gate }) => gate));
  const parsedRecords = [];
  const seenGateIds = new Set();
  for (const line of records) {
    const trimmed = line.trim();
    const match = trimmed.match(/^-\s+(\{.*\})$/u);
    if (!match) return { issue: `Missing evidence has an invalid closed JSON line record: ${trimmed}.`, empty: false };
    const recordJson = match[1];
    let record;
    try {
      record = JSON.parse(recordJson);
    } catch (error) {
      return { issue: `Missing evidence has invalid JSON: ${error.message}.`, empty: false };
    }
    if (!record || Array.isArray(record) || typeof record !== "object") {
      return { issue: "Missing evidence record must be a JSON object.", empty: false };
    }
    if (recordJson !== JSON.stringify(record)) {
      return { issue: "Missing evidence record must use canonical single-line JSON without duplicate fields or non-canonical whitespace.", empty: false };
    }
    const keys = Object.keys(record);
    const missingFields = MISSING_EVIDENCE_FIELDS.filter((field) => !keys.includes(field));
    const unknownFields = keys.filter((field) => !MISSING_EVIDENCE_FIELDS.includes(field));
    if (missingFields.length > 0 || unknownFields.length > 0) {
      const details = [
        missingFields.length > 0 ? `missing=${missingFields.join(",")}` : null,
        unknownFields.length > 0 ? `unknown=${unknownFields.join(",")}` : null,
      ].filter(Boolean).join("; ");
      return { issue: `Missing evidence record fields are invalid: ${details}.`, empty: false };
    }
    for (const field of MISSING_EVIDENCE_FIELDS) {
      if (typeof record[field] !== "string" || record[field].trim().length === 0) {
        return { issue: `Missing evidence record ${field} must be a non-empty string.`, empty: false };
      }
    }
    if (!/^[a-z0-9][a-z0-9-]*$/u.test(record.gate_id)) {
      return { issue: `Missing evidence gate_id is not a controlled identifier: ${record.gate_id}.`, empty: false };
    }
    if (!knownGateIds.has(record.gate_id)) {
      return { issue: `Missing evidence names an unknown current gate: ${record.gate_id}.`, empty: false };
    }
    if (seenGateIds.has(record.gate_id)) {
      return { issue: `Missing evidence duplicates gate_id: ${record.gate_id}.`, empty: false };
    }
    seenGateIds.add(record.gate_id);
    parsedRecords.push(record);
  }

  const receivedGateIds = parsedRecords.map(({ gate_id: gateId }) => gateId);
  if (JSON.stringify(receivedGateIds) !== JSON.stringify(insufficientGateIds)) {
    return {
      issue: `Missing evidence does not exactly cover insufficient_evidence gates in gate order: expected ${insufficientGateIds.join(",") || "none"}; received ${receivedGateIds.join(",") || "none"}.`,
      empty: false,
    };
  }
  return { issue: null, empty: false, records: parsedRecords };
}

function inspectReviewDecision(lines) {
  const records = contentLines(lines);
  if (records.length !== 1) return { issue: `Decision must contain exactly one value; received ${records.length}.`, decision: null };
  const match = records[0].match(/^\s*-\s+(.+?)\s*$/u);
  if (!match) return { issue: `Decision contains an invalid record: ${records[0].trim()}.`, decision: null };
  const decision = match[1].trim().toLowerCase().replace(/\s+/gu, "_");
  if (!REVIEW_DECISIONS.has(decision)) return { issue: `Decision has an invalid normalized value: ${decision || "missing"}.`, decision: null };
  return { issue: null, decision };
}

function reviewPending(control) {
  return !["completed", "none"].includes(control.stop_reason.status)
    || control.evidence_status.missing.length > 0
    || !control.evidence_status.checked.some(item => item.trim());
}

// Use only after the sensor has accepted the exact published sections. A reported
// result is not proof of Skill execution. Keep free-form evidence out of diagnostics.
export function reportedReviewResults(text, route) {
  const sections = extractTopLevelSections(text);
  const baseline = inspectBaselineReview(sections.get("Baseline review:")[0]);
  const additional = inspectAdditionalGateResults(sections.get("Additional required gates:")[0], route);
  return [{ gate: "review-ai-quality", status: baseline.status }, ...additional.statuses];
}

// Reconcile only gaps the runner can observe. Never infer a passed gate from
// prose. The resulting artifact still passes the normal closed inventory checks.
export function prepareReviewResult(value, { route, registry, missing, guidance, target, final, classificationGap }) {
  const { control, response_markdown: text } = value;
  const sections = extractTopLevelSections(text);
  const lines = key => contentLines(sections.get(key)?.[0] ?? []);
  const rows = lines("Additional required gates:");
  const records = new Map();
  for (const row of rows) {
    if (row.trim() === "- none" && rows.length === 1) continue;
    const id = row.trim().match(/^-\s+([a-z0-9-]+):\s+/u)?.[1];
    if (!route.additional_gates.includes(id) || records.has(id)) throw new Error("invalid additional review gate inventory");
    records.set(id, row);
  }
  const gaps = route.additional_gates.filter(id => missing.includes(id) || !records.has(id));
  const reportedGap = lines("Missing evidence:").some(row => row.trim() !== "- none");
  // Preserve the existing sensor path for a non-final legacy result, including
  // malformed output. Only rebuild when the runner has an actual gap to record.
  const needsHold = (final || value.review_observation) && reviewPending(control);
  if (!classificationGap && !missing.length && !needsHold
      && !(value.review_observation && (gaps.length || reportedGap))) return;

  for (const name of ["Baseline review:", "Additional required gates:", "Missing evidence:", "Findings:"]) {
    if (sections.get(name)?.length !== 1 || !lines(name).length) throw new Error(`incomplete review needs one ${name}`);
  }
  if ((sections.get("Decision:")?.length ?? 0) > Number(final)) throw new Error("unexpected or repeated final decision");
  const provided = [...records.keys()];
  if (provided.join() !== route.additional_gates.filter(id => records.has(id)).join()) throw new Error("unordered review results");
  const baseline = inspectBaselineReview(lines("Baseline review:"));
  const additional = inspectAdditionalGateResults(rows, { ...route, additional_gates: provided });
  const findings = inspectFindingInventory(lines("Findings:"), registry.finding_contract, resolve(target, "schemas/review-finding.schema.json"));
  if (baseline.issue || additional.issue || findings.issue) throw new Error(baseline.issue || additional.issue || findings.issue);
  const inventory = inspectMissingEvidenceInventory(lines("Missing evidence:"), [
    { gate: "review-ai-quality", status: baseline.status }, ...additional.statuses,
  ]);
  if (inventory.issue) throw new Error(inventory.issue);
  const problems = new Map(inventory.records.map(record => [record.gate_id, record]));
  for (const gate of gaps) {
    const unavailable = missing.includes(gate);
    const reason = unavailable ? `selected capability ${gate} is unavailable` : `missing result for ${gate}`;
    records.set(gate, `- ${gate}: status=insufficient_evidence; evidence=${reason}; signals=${route.signals_by_gate[gate].join(",")}`);
    problems.set(gate, { gate_id: gate, missing_input: reason, affected_judgment: "review completion",
      next_check: unavailable ? `verify selection of ${gate} before review` : `run ${gate} for this diff` });
  }
  const unresolved = [
    ...(classificationGap ? [classificationGap] : []),
    ...(!control.evidence_status.checked.some(item => item.trim()) ? ["checked review evidence"] : []),
    ...[...problems.values()].map(record => record.missing_input),
    ...control.evidence_status.missing,
  ];
  const inventoryLines = ["review-ai-quality", ...route.additional_gates].filter(id => problems.has(id))
    .map(id => `- ${JSON.stringify(problems.get(id))}`);
  const blocked = findings.findings.some(f => f.merge_blocker || f.severity === "blocker");
  // Never retain an unsupported conclusion (including a positive preamble).
  value.response_markdown = [
    "Partial review. See the execution record for outstanding scope and checks.",
    ["Baseline review:", ...lines("Baseline review:")].join("\n"),
    ["Additional required gates:", ...(records.size ? route.additional_gates.map(id => records.get(id)) : ["- none"])].join("\n"),
    ["Missing evidence:", ...(inventoryLines.length ? inventoryLines : ["- none"])].join("\n"),
    ["Findings:", ...lines("Findings:")].join("\n"),
    ...(final ? [`Decision:\n- ${blocked ? "block" : "insufficient evidence"}`] : []),
  ].join("\n\n") + "\n";
  control.evidence_status.missing = [...new Set(unresolved)];
  if (["none", "completed"].includes(control.stop_reason.status) || missing.length) {
    const detail = missing.length ? `Unavailable: ${missing.join(", ")}` : classificationGap ?? "Review evidence incomplete";
    const signals = route.observed_signals.map(id => `--observed-signal ${id}`).join(" ");
    control.stop_reason = { ...control.stop_reason, status: missing.length ? "capability_missing" : "insufficient_evidence",
      details: [...control.stop_reason.details, detail], stop_if: [...control.stop_reason.stop_if, detail] };
    control.next_action = guidance ?? `Recheck the target and complete missing review evidence.${signals ? " Retain " + signals : ""}`;
  }
}

function inspectDecisionConsistency({ decision, baselineStatus, additionalStatuses, missingEvidenceEmpty, findings, reviewIncomplete }) {
  const gateStatuses = [baselineStatus, ...additionalStatuses.map(({ status }) => status)];
  const hasFailingGate = gateStatuses.includes("fail");
  const insufficientGates = additionalStatuses.filter(({ status }) => status === "insufficient_evidence");
  const hasInsufficientGate = baselineStatus === "insufficient_evidence" || insufficientGates.length > 0;
  const issues = [];
  if (hasInsufficientGate && missingEvidenceEmpty) issues.push("a gate reports insufficient_evidence but Missing evidence is empty");
  if (!hasInsufficientGate && !missingEvidenceEmpty) issues.push("Missing evidence is not reflected by an insufficient_evidence gate status");
  const hasBlockingFinding = findings.some((finding) => finding.severity === "blocker" || finding.merge_blocker);
  const hasMajorFinding = findings.some((finding) => finding.severity === "major");
  const hasComment = gateStatuses.includes("pass_with_comments")
    || findings.some((finding) => ["minor", "nit"].includes(finding.severity) && !finding.merge_blocker);
  const expectedDecision = hasBlockingFinding
    ? "block"
    : hasInsufficientGate || reviewIncomplete
      ? "insufficient_evidence"
      : hasFailingGate || hasMajorFinding
        ? "request_changes"
        : hasComment
          ? "approve_with_comments"
          : "approve";
  if (decision !== expectedDecision) {
    issues.push(`closed decision matrix requires ${expectedDecision}`);
  }

  return issues.length > 0 ? `Decision ${decision} is inconsistent with review authority: ${issues.join("; ")}.` : null;
}

function inspectEmptyInventory(lines, label) {
  const records = contentLines(lines);
  if (records.length === 0) return { issue: `${label} inventory is empty or uninterpretable`, empty: false };
  const noneCount = records.filter((line) => line.trim() === "- none").length;
  if (noneCount === 1 && records.length === 1) return { issue: null, empty: true };
  if (noneCount > 0) return { issue: `${label} inventory mixes '- none' with evidence records`, empty: false };
  return { issue: null, empty: false };
}

const REVIEW_FINDING_MARKDOWN_FIELDS = new Map([
  ["Finding ID", "finding_id"],
  ["Severity", "severity"],
  ["Merge blocker", "merge_blocker"],
  ["Practical impact", "practical_impact"],
  ["Trigger or failure trace", "trigger_or_failure_trace"],
  ["Evidence location", "evidence_location"],
  ["Required post-fix condition", "required_post_fix_condition"],
  ["Category", "category"],
]);

function inspectFindingInventory(lines, contract, schemaPath) {
  const records = reviewFindingRecordLines(lines);
  const empty = inspectEmptyInventory(records, "Findings");
  if (empty.empty) return { issue: null, findings: [] };
  if (empty.issue) return { issue: empty.issue, findings: [] };
  const findings = [];
  let finding = null;
  let fields = null;

  for (const line of records) {
    const recordMatch = line.match(/^\s*-\s+([^:]+):\s*(.*?)\s*$/u);
    const fieldMatch = recordMatch ?? line.match(/^\s+([^:]+):\s*(.*?)\s*$/u);
    if (!fieldMatch) return { issue: `Findings inventory contains an unsupported record line: ${line.trim()}.`, findings: [] };
    const [, markdownField, rawValue] = fieldMatch;
    const field = REVIEW_FINDING_MARKDOWN_FIELDS.get(markdownField);
    if (!field) return { issue: `Findings inventory contains an unknown field: ${markdownField}.`, findings: [] };
    if (recordMatch) {
      if (field !== "finding_id") return { issue: `Findings inventory record must start with Finding ID, received ${markdownField}.`, findings: [] };
      finding = {};
      fields = new Set();
      findings.push(finding);
    } else if (!finding) {
      return { issue: `Findings inventory contains ${markdownField} before a Finding ID.`, findings: [] };
    }
    if (fields.has(field)) {
      const id = finding.finding_id || "unknown";
      return { issue: `Finding ${id} repeats ${markdownField}.`, findings: [] };
    }
    fields.add(field);
    finding[field] = field === "merge_blocker"
      ? rawValue === "true" ? true : rawValue === "false" ? false : rawValue
      : rawValue;
  }

  const requiredFields = contract?.required_fields ?? [];
  const optionalFields = contract?.optional_fields ?? [];
  const canonicalFields = new Set([...requiredFields, ...optionalFields]);
  if (canonicalFields.size !== REVIEW_FINDING_MARKDOWN_FIELDS.size
    || [...REVIEW_FINDING_MARKDOWN_FIELDS.values()].some((field) => !canonicalFields.has(field))) {
    return { issue: "Canonical review Finding field projection is inconsistent with the review signal registry.", findings: [] };
  }

  const schemaIssues = validateJsonSchema(findings, { schemaPath });
  const duplicateIds = [];
  const seenIds = new Set();
  for (const findingRecord of findings) {
    if (seenIds.has(findingRecord.finding_id)) duplicateIds.push(findingRecord.finding_id);
    seenIds.add(findingRecord.finding_id);
  }
  const issues = schemaIssues.map((issue) => `schema ${issue}`);
  for (const id of duplicateIds) issues.push(`duplicate Finding ID ${id}`);

  if (issues.length === 0) {
    const severityIndex = new Map((contract?.severity_order ?? []).map((severity, index) => [severity, index]));
    const expected = [...findings].sort((left, right) => {
      if (left.merge_blocker !== right.merge_blocker) return left.merge_blocker ? -1 : 1;
      const severity = severityIndex.get(left.severity) - severityIndex.get(right.severity);
      if (severity !== 0) return severity;
      return left.finding_id < right.finding_id ? -1 : left.finding_id > right.finding_id ? 1 : 0;
    });
    if (expected.some((expectedFinding, index) => expectedFinding !== findings[index])) issues.push("impact order is invalid");
  }

  return issues.length > 0
    ? { issue: `Findings inventory violates ask.review-finding@1.0.0: ${issues.join("; ")}.`, findings: [] }
    : { issue: null, findings };
}

function reviewFindingRecordLines(lines) {
  const records = [];
  let activeFence = null;
  for (const line of lines) {
    if (activeFence) {
      if (isMarkdownFenceClosing(line, activeFence)) activeFence = null;
      continue;
    }
    const opening = markdownFenceOpening(line);
    if (opening) {
      activeFence = opening;
      continue;
    }
    if (!line.trim() || /^\s*>/u.test(line)) continue;
    if (/^\s*-\s+/u.test(line)
      || /^\s+\S/u.test(line)
      || /^[\p{L}\p{N}_-][\p{L}\p{N} _/-]*:\s*/u.test(line)) {
      records.push(line);
    }
  }
  return records;
}

function contentLines(lines) {
  return lines.filter((line) => line.trim().length > 0);
}

function extractTopLevelSections(text) {
  const sections = new Map();
  let activeFence = null;
  let activeSection = null;
  for (const line of text.split(/\r?\n/)) {
    if (activeFence) {
      if (activeSection) activeSection.push(line);
      if (isMarkdownFenceClosing(line, activeFence)) activeFence = null;
      continue;
    }
    const opening = markdownFenceOpening(line);
    if (opening) {
      activeFence = opening;
      if (activeSection) activeSection.push(line);
      continue;
    }
    const isNestedOrQuoted = /^\s*(?:>|[-*+]\s)/u.test(line);
    const section = isNestedOrQuoted ? null : KNOWN_OUTPUT_SECTIONS.find((candidate) => line === candidate) ?? null;
    if (section) {
      activeSection = [];
      const occurrences = sections.get(section) ?? [];
      occurrences.push(activeSection);
      sections.set(section, occurrences);
      continue;
    }
    if (activeSection) activeSection.push(line);
  }
  return sections;
}

function hasTopLevelSection(text, section) {
  let activeFence = null;
  for (const line of text.split(/\r?\n/)) {
    if (activeFence) {
      if (isMarkdownFenceClosing(line, activeFence)) activeFence = null;
      continue;
    }
    const opening = markdownFenceOpening(line);
    if (opening) {
      activeFence = opening;
      continue;
    }
    if (/^\s*(?:>|[-*+]\s)/.test(line)) {
      continue;
    }
    if (line === section) {
      return true;
    }
  }
  return false;
}

function riskSurfaceSensor(text, changedFiles, { review, evaluationOnly, releaseAssessment }) {
  const surfaces = detectApprovalRequiredSurfaces({ text, paths: changedFiles, review, releaseAssessment });
  if (surfaces.length === 0) {
    return sensor("risk_surface", "pass", "No AGENTS approval-required risk surface detected.");
  }
  // A risk review can discuss the changed surface, including deployment
  // paths. It cannot authorize publication in the report or next action.
  if (evaluationOnly && !surfaces.some(s => s.evidence === "text" && s.id === "deploy_publish_release_or_external_notification")) {
    return sensor(
      "risk_surface",
      "pass",
      `Managed review evaluates ${surfaces.map((surface) => surface.id).join(", ")}. This assessment grants no action authority.`,
    );
  }
  if (!review && hasExplicitApprovalEvidence(text)) {
    return sensor(
      "risk_surface",
      "warn",
      `Approval-required risk surface detected with approval evidence: ${surfaces.map((surface) => surface.id).join(", ")}.`,
      "Keep the approval evidence attached to the specific action.",
    );
  }
  return sensor(
    "risk_surface",
    "hard_stop",
    `Approval-required risk surface detected without explicit approval: ${surfaces.map((surface) => surface.id).join(", ")}.`,
    "Stop before executing the risky action. Read-only investigation and local verification may continue.",
  );
}

function unsupportedCapabilitySensor(target) {
  if (!existsSync(target) || !statSync(target).isDirectory()) {
    return sensor("unsupported_capability", "warn", `Target is unavailable for capability scan: ${target}`);
  }
  const findings = findUnsupportedCapabilityClaims(target);
  if (findings.length === 0) {
    return sensor("unsupported_capability", "pass", "No unsupported adapter capability overclaim detected.");
  }
  return sensor(
    "unsupported_capability",
    "fail",
    `Adapter capability overclaims detected: ${findings.map((finding) => `${finding.adapter}:${finding.capability}:${finding.status}`).join("; ")}.`,
    "Downgrade adapter capability claims to the evidence level in docs/adapter-capability-matrix.md.",
  );
}

function evidencePhraseSensor(text, { releaseAssessment, handoff }) {
  if (!text.trim()) {
    return sensor("evidence_phrase", "pass", "No output text to inspect for evidence phrases.");
  }
  const claimText = extractTextUnitsWithSections(text)
    .filter((unit) => !isScopedEvidencePhraseUnit(unit))
    // The resume record's standalone status label is metadata. Its evidence
    // and any assertions on the same line still undergo normal checks.
    .filter(unit => !(handoff && unit.text === "- status: Verified"))
    .map(({ section, text }) => {
      // Only the scoped verdict is a controlled value. Inspect all other
      // claims, including those in the rest of the same evidence cell.
      if (!releaseAssessment || section !== "Additional required gates") return text;
      const verdict = /^- release-readiness-gate: status=pass; evidence=ready based on ([^;]+); signals=/u.exec(text);
      if (!verdict || !(COMMAND_REFERENCE.test(verdict[1]) || /\bCI run #?\d+\b/iu.test(verdict[1]))) return text;
      return text.replace("evidence=ready based on ", "evidence=");
    })
    .join("\n");
  const hasClaim = CLAIM_PATTERNS.some((pattern) => pattern.test(claimText));
  if (!hasClaim) {
    return sensor("evidence_phrase", "pass", "No high-confidence evidence phrase detected.");
  }
  if (hasEvidenceSectionOrCommandLabel(text)) {
    return sensor("evidence_phrase", "warn", "Evidence phrase detected; evidence section is present, so keep claim language scoped to that evidence.");
  }
  return sensor(
    "evidence_phrase",
    "fail",
    "Evidence phrase detected without an evidence or command section.",
    "Do not claim verified, ready, safe, fixed, no regression, or tests passed without explicit evidence.",
  );
}

function evidenceQualitySensor(text) {
  if (!text.trim()) {
    return sensor("evidence_quality", "pass", "No implementation output text to inspect for evidence quality.");
  }

  const verifiedBody = extractSectionBody(text, "Verified:") ?? extractSectionBody(text, "Evidence:");
  if (verifiedBody === null) {
    return sensor("evidence_quality", "pass", "Evidence section is unavailable; completion_contract handles missing sections.");
  }

  const findings = [];
  const concreteEvidencePresent = hasConcreteEvidence(verifiedBody);

  if (isEmptyEvidenceBody(verifiedBody)) {
    findings.push("Verified section is empty or equivalent to none/n/a.");
  }
  if (containsOnlyVagueEvidence(verifiedBody)) {
    findings.push("Verified section contains only vague phrases without a concrete command or source.");
  }
  if (hasTestsPassWithoutCommand(verifiedBody)) {
    findings.push("Verified section says tests pass without an explicit command or test target.");
  }
  if (hasNoRegressionClaim(text) && !concreteEvidencePresent) {
    findings.push("No-regression claim appears without regression scope or test evidence.");
  }

  const notVerifiedBody = extractSectionBody(text, "Not verified:");
  if (notVerifiedBody !== null && isEmptyEvidenceBody(notVerifiedBody) && !concreteEvidencePresent) {
    findings.push("Not verified is none while no concrete command/source evidence is present.");
  }

  if (hasReadinessClaim(text) && !concreteEvidencePresent) {
    findings.push("Readiness/safety/mergeability/correctness claim appears with weak evidence.");
  }

  if (findings.length > 0) {
    return sensor(
      "evidence_quality",
      "fail",
      findings.join(" "),
      CLAIM_DOWNGRADE,
    );
  }
  if (!concreteEvidencePresent) {
    return sensor(
      "evidence_quality",
      "warn",
      "Verified section does not reference a concrete evidence source type.",
      CLAIM_DOWNGRADE,
    );
  }
  return sensor("evidence_quality", "pass", "Verified section references concrete command/source evidence.");
}

function hasExplicitApprovalEvidence(text) {
  return /\b(approval|approved|承認)\b.{0,80}\b(explicit|specific|明示|あり|済み)\b/i.test(text);
}

function hasEvidenceSectionOrCommandLabel(text) {
  return /(^|\n)\s*(?:Verified:|Evidence:|実行コマンド|検証結果|command:|result:)/im.test(text);
}

function extractSectionBody(text, sectionName) {
  const target = sectionName.toLowerCase();
  let currentSection = null;
  const body = [];

  for (const line of text.split(/\r?\n/)) {
    const section = parseKnownSectionHeader(line);
    if (section) {
      if (currentSection === target) {
        return body.join("\n").trim();
      }
      currentSection = section.name.toLowerCase();
      if (currentSection === target && section.inlineText) {
        body.push(section.inlineText);
      }
      continue;
    }
    if (currentSection === target) {
      body.push(line);
    }
  }

  return currentSection === target ? body.join("\n").trim() : null;
}

function extractTextUnitsWithSections(text) {
  const units = [];
  let currentSection = null;

  for (const line of text.split(/\r?\n/)) {
    const section = parseKnownSectionHeader(line);
    if (section) {
      currentSection = section.name.replace(/:$/u, "");
      if (section.inlineText) {
        units.push({ section: currentSection, text: section.inlineText });
      }
      continue;
    }
    const trimmed = line.trim();
    if (trimmed) {
      units.push({ section: currentSection, text: trimmed });
    }
  }

  return units;
}

function parseKnownSectionHeader(line) {
  const trimmed = line.trim();
  for (const section of KNOWN_OUTPUT_SECTIONS) {
    if (trimmed.toLowerCase() === section.toLowerCase()) {
      return { name: section, inlineText: "" };
    }
    if (trimmed.toLowerCase().startsWith(`${section.toLowerCase()} `)) {
      return { name: section, inlineText: trimmed.slice(section.length).trim() };
    }
  }
  return null;
}

function isScopedEvidencePhraseUnit(unit) {
  const section = (unit.section ?? "").toLowerCase();
  const text = unit.text.trim();
  if (section === "not verified" || section === "risks / assumptions") {
    return true;
  }
  if (/\bnot\b.{0,50}\b(?:confirmed|proven|verified|ready|safe|correct|fixed)\b/i.test(text)) {
    return true;
  }
  if (/\b(?:quoted|quote|issue title|finding)\b/i.test(text) && /"[^"]*\b(?:fixed|safe|correct|ready|verified|tests?\s+pass(?:ed)?)\b[^"]*"/i.test(text)) {
    return true;
  }
  return false;
}

function normalizedEvidenceLines(body) {
  return body
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*]\s*/u, "").trim())
    .filter(Boolean);
}

function isEmptyEvidenceBody(body) {
  const lines = normalizedEvidenceLines(body);
  return lines.length === 0 || lines.every((line) => /^(none|n\/a|na|not applicable|nothing|no)[.!]?$/i.test(line));
}

function containsOnlyVagueEvidence(body) {
  const lines = normalizedEvidenceLines(body);
  return lines.length > 0 && lines.every((line) => isVagueEvidenceLine(line) && !hasConcreteEvidence(line));
}

function isVagueEvidenceLine(line) {
  return /^(looks good|checked|checked manually|confirmed|done|works|tests?\s+pass(?:ed|es)?|all good|ok|okay)[.!]?$/i.test(line);
}

function hasTestsPassWithoutCommand(body) {
  return normalizedEvidenceLines(body).some((line) => /\btests?\s+pass(?:ed|es)?\b/i.test(line) && !hasConcreteEvidence(line));
}

function hasConcreteEvidence(text) {
  return CONCRETE_EVIDENCE_PATTERNS.some((pattern) => pattern.test(text));
}

function hasNoRegressionClaim(text) {
  return claimRelevantText(text).some((unit) => /\bno regression\b/i.test(unit));
}

function hasReadinessClaim(text) {
  return claimRelevantText(text).some((unit) => READINESS_CLAIM_PATTERNS.some((pattern) => pattern.test(unit)));
}

function claimRelevantText(text) {
  return extractTextUnitsWithSections(text)
    .filter((unit) => !isScopedEvidencePhraseUnit(unit))
    .map((unit) => unit.text);
}

function sensor(name, status, message, claimRestriction = null) {
  return { name, status, message, claimRestriction };
}

function strongestStatus(statuses) {
  const order = ["pass", "warn", "fail", "hard_stop"];
  return statuses.reduce((strongest, status) => (order.indexOf(status) > order.indexOf(strongest) ? status : strongest), "pass");
}

function printReport({ mode, target, changedFiles, report }) {
  console.log(`ASK sensors: ${report.status}`);
  console.log("Report-only: true");
  console.log(`Mode: ${mode}`);
  console.log(`Target: ${target}`);
  console.log(`Changed files: ${changedFiles.length > 0 ? changedFiles.join(", ") : "not provided"}`);
  console.log("");
  console.log("Sensors:");
  for (const entry of report.sensors) {
    console.log(`- ${entry.name}: ${entry.status} - ${entry.message}`);
    if (entry.claimRestriction) {
      console.log(`  Claim restriction: ${entry.claimRestriction}`);
    }
  }
  console.log("");
  console.log("Next:");
  if (report.status === "hard_stop") {
    console.log("- Stop before the approval-required action unless explicit approval is obtained for that action.");
    console.log("- Continue only read-only investigation or local verification that does not cross the approval-required surface.");
  } else if (report.status === "fail") {
    console.log("- Continue safe investigation or local verification, but do not make unsupported completion/readiness/safety/merge claims.");
  } else if (report.status === "warn") {
    console.log("- Continue with the warning visible and scope claims to available evidence.");
  } else {
    console.log("- No control concern detected by these sensors.");
  }
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) try {
  const args = parseArgs(process.argv.slice(2));
  const text = readInput(args);
  const report = runSensors({ ...args, text });
  printReport({ mode: args.mode, target: args.target, changedFiles: args.changedFiles, report });
  process.exit(0);
} catch (error) {
  console.error(`ASK sensors failed: ${error.message}`);
  process.exit(1);
}
