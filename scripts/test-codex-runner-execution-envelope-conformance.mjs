#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fixtureRoot = realpathSync(mkdtempSync(resolve(tmpdir(), "codex-envelope-conformance-")));
const target = resolve(fixtureRoot, "adopting-project");
const coreInstaller = resolve(repoRoot, "scripts/install-kernel.mjs");
const codexInstaller = resolve(repoRoot, "scripts/install-codex-adapter.mjs");
const manifest = JSON.parse(readFileSync(resolve(repoRoot, "manifest.json"), "utf8"));

function runNode(args, { cwd = repoRoot, env = {} } = {}) {
  const childEnvironment = { ...process.env, ...env };
  for (const name of ["CODEX_API_KEY", "OPENAI_API_KEY"]) if (!Object.hasOwn(env, name)) delete childEnvironment[name];
  return spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    env: childEnvironment,
    maxBuffer: 20 * 1024 * 1024,
  });
}

function runGit(args, { cwd = target } = {}) {
  return spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  });
}

function hashText(value) {
  return createHash("sha256").update(value).digest("hex");
}

function stableCanonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableCanonicalJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableCanonicalJson(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

function canonicalValueDigest(value) {
  return `sha256:${hashText(stableCanonicalJson(value ?? null))}`;
}

function assertPass(label, result) {
  assert.equal(result.status, 0, `${label} failed\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`);
}

function runnerFailureDetails(result, report) {
  return JSON.stringify({
    exit_status: result.status,
    signal: result.signal,
    error: result.error ? { code: result.error.code, message: result.error.message } : null,
    stderr: result.stderr,
    failures: report.failures,
  });
}

function structuredResult(responseMarkdown, control = {}) {
  return {
    schema_version: "1.0.0",
    response_markdown: responseMarkdown,
    control: {
      evidence_status: { checked: ["isolated adopting-project fixture"], missing: [], ...(control.evidence_status ?? {}) },
      stop_reason: { status: "completed", details: [], human_decision_required: [], stop_if: [], ...(control.stop_reason ?? {}) },
      next_action: control.next_action ?? "continue the bounded fixture",
    },
  };
}

function reviewResponse({
  baselineStatus = "pass",
  additionalGates = "- none",
  missingEvidence = "- none",
  findings = "- none",
  decision,
}) {
  return `Baseline review:
- Gate: review-ai-quality
- Status: ${baselineStatus}
- Evidence: isolated installed-runner fixture

Additional required gates:
${additionalGates}

Missing evidence:
${missingEvidence}

Findings:
${findings}
${decision === undefined ? "" : `
Decision:
- ${decision}`}
`;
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

function findingMarkdown({
  findingId = "F-COMPLETE",
  severity = "minor",
  mergeBlocker = "false",
  practicalImpact = "callers receive an incorrect review decision",
  triggerOrFailureTrace = "managed review -> finding inventory",
  evidenceLocation = "scripts/ask-sensors.mjs",
  requiredPostFixCondition = "the closed finding inventory is accepted",
  category = "correctness",
} = {}) {
  return `- Finding ID: ${findingId}
  Severity: ${severity}
  Merge blocker: ${mergeBlocker}
  Practical impact: ${practicalImpact}
  Trigger or failure trace: ${triggerOrFailureTrace}
  Evidence location: ${evidenceLocation}
  Required post-fix condition: ${requiredPostFixCondition}${category === null ? "" : `\n  Category: ${category}`}`;
}

function withoutFindingField(markdown, field) {
  return markdown.split("\n").filter((line) => !line.match(new RegExp(`^\\s*(?:-\\s+)?${field}:`, "u"))).join("\n");
}

function fencedFindingExample({ opening = "```", closing = opening, body }) {
  return `${opening}markdown
${body}
${closing}`;
}

function quotedFindingExample(body) {
  return body.split("\n").map((line) => `> ${line}`).join("\n");
}

const modeCases = [
  {
    prompt: "skill-implement.md",
    mode: "implementation",
    emission: "sidecar",
    response: `Implementation Contract:
- Artifact ID: IMPL-CONFORMANCE
- Upstream refs: WP-CONFORMANCE, VER-CONFORMANCE
- Actual change boundary: isolated fixture
- Verification attempted: node scripts/test-codex-runner-execution-envelope-conformance.mjs
- Evidence references: evidence below
- Handoff state: review pending

Evidence:
- Implementation Contract ref: IMPL-CONFORMANCE
- command: node scripts/test-codex-runner-execution-envelope-conformance.mjs
  result: pass
`,
  },
  {
    prompt: "skill-investigate.md",
    mode: "investigation",
    emission: "sidecar",
    response: `Findings:
- Reproduced the isolated fixture.

Cause:
- Fixture cause.

Changed:
- None.

Evidence:
- command: node scripts/test-codex-runner-execution-envelope-conformance.mjs
  result: pass
- Unknown: external runtime unavailable.
`,
  },
  {
    prompt: "skill-review.md",
    mode: "review",
    emission: "sidecar",
    finalDecision: true,
    gatesObserved: true,
    response: `Baseline review:
- Gate: review-ai-quality
- Status: pass
- Evidence: isolated fixture

Additional required gates:
- none

Missing evidence:
- none

Findings:
- none

Decision:
- approve
`,
  },
  {
    prompt: "skill-verify.md",
    mode: "verification",
    emission: "sidecar",
    response: `Verification Contract:
- Artifact ID: VER-CONFORMANCE
- Behavior to prove: installed runner binds the verification profile.

Evidence:
- Verification Contract ref: VER-CONFORMANCE
- command: node scripts/test-codex-runner-execution-envelope-conformance.mjs
  result: pass
`,
  },
  {
    prompt: "skill-handoff.md",
    mode: "handoff",
    emission: "inline_required",
    response: `Task:
- Continue the bounded fixture.

Context:
- Exact isolated adopting-project state.

Allowed scope:
- Fixture only.

Forbidden scope:
- External effects.

Expected output:
- Bounded continuation artifact.

Verification:
- node scripts/test-codex-runner-execution-envelope-conformance.mjs

Unverified evidence:
- External runtime.
`,
  },
];
const legacyEnvelope = `Execution Envelope:
\`\`\`json
${JSON.stringify({
  schema_version: "1.0.0",
  route: {
    work_mode: "実装",
    operating_mode: "delivery_quality",
    user_facing: "implement and verify the scoped change",
    internal: { primary: "controlled-implementation", secondary: ["test-first-verification"] },
  },
  evidence_status: { checked: ["legacy inline fixture"], missing: [] },
  stop_reason: { status: "completed", details: [], human_decision_required: [], stop_if: [] },
  next_action: "continue the bounded fixture",
}, null, 2)}
\`\`\`
`;

try {
  const sourceRunner = resolve(repoRoot, "scripts/codex-exec-runner.mjs");
  const importedRunner = runNode(["--input-type=module", "--eval", `await import(${JSON.stringify(pathToFileURL(sourceRunner).href)}); console.log("runner-import-only");`]);
  assertPass("runner import does not execute its CLI", importedRunner);
  assert.equal(importedRunner.stdout.trim(), "runner-import-only");
  assert.equal(importedRunner.stderr, "");
  const linkedRunner = resolve(fixtureRoot, "linked-runner.mjs");
  symlinkSync(sourceRunner, linkedRunner);
  const linkedEntry = runNode([linkedRunner, "--unknown-conformance-option"]);
  assert.equal(linkedEntry.status, 1, "symlink CLI entry must run argument validation rather than silently succeed");
  assert.match(linkedEntry.stderr, /Unknown argument: --unknown-conformance-option/);

  assertPass("core install", runNode([coreInstaller, "--target", target]));
  assertPass("full Codex adapter install", runNode([codexInstaller, "--target", target, "--profile", "full"]));
  for (const runtime of [
    "codex-risk-approval.mjs",
    "codex-risk-action.schema.json",
    "codex-risk-approval-request.schema.json",
    "codex-risk-approval.schema.json",
  ]) assert.equal(existsSync(resolve(target, "scripts", runtime)), true, `installed projection must include ${runtime}`);

  const runner = resolve(target, "scripts/codex-exec-runner.mjs");
  const fakeCodex = resolve(target, "fake-codex");
  const riskPlatform = {
    "darwin:arm64": { targetTriple: "aarch64-apple-darwin", platformPackage: "codex-darwin-arm64" },
    "darwin:x64": { targetTriple: "x86_64-apple-darwin", platformPackage: "codex-darwin-x64" },
    "linux:arm64": { targetTriple: "aarch64-unknown-linux-musl", platformPackage: "codex-linux-arm64" },
    "linux:x64": { targetTriple: "x86_64-unknown-linux-musl", platformPackage: "codex-linux-x64" },
  }[`${process.platform}:${process.arch}`];
  assert.ok(riskPlatform, `risk executor fixture does not support ${process.platform}/${process.arch}`);
  const { targetTriple, platformPackage } = riskPlatform;
  const riskPackageRoot = resolve(fixtureRoot, "risk-codex-package");
  const riskCodexLauncher = resolve(riskPackageRoot, "bin/codex.js");
  const riskPlatformRoot = resolve(riskPackageRoot, "node_modules/@openai", platformPackage);
  const riskNativeCodex = resolve(riskPlatformRoot, `vendor/${targetTriple}/bin/codex`);
  writeFileSync(
    fakeCodex,
    `#!/bin/sh
while [ "$#" -gt 0 ]; do
  if [ "$1" = "--output-last-message" ]; then output="$2"; shift 2; continue; fi
  shift
done
if [ -n "$ASK_FAKE_INVOCATION_PATH" ]; then printf '%s\n' "invoked" >> "$ASK_FAKE_INVOCATION_PATH"; fi
if [ -n "$ASK_FAKE_STDIN_PATH" ]; then cat > "$ASK_FAKE_STDIN_PATH"; else cat > /dev/null; fi
if [ -z "$ASK_FAKE_RESULT_PATH" ]; then exit 3; fi
case "$ASK_FAKE_GRAPH_STEP" in
  create)
    printf '%s\n' '{"artifact_id":"order__summary--requirement","kind":"requirement","status":"accepted","revision":1,"applies_to":["demo"]}' > graph-rules/summary.json
    printf '%s\n' '// @ask-implements {"artifact_id":"order__summary--requirement","kind":"requirement","observed_revision":1}' 'private fixture code' > graph-src/display.js
    ;;
  update) mv graph-src/display.js graph-src/total.js ;;
  failed) rm graph-src/total.js; exit 9 ;;
  state) printf '{}' > .agent-spectrum-kernel/codex-install-state.json ;;
  projection) printf ' ' >> .agents/skills/traceability-visualization/references/traceability.mjs ;;
  history) printf '{"project":"other","version":1}' > .ask/config/project.json ;;
  scope) printf '{"projects":[]}' > .ask/models/profile.json ;;
esac
cp "$ASK_FAKE_RESULT_PATH" "$output"
`,
  );
  chmodSync(fakeCodex, 0o755);
  // The managed runner supplies a prompt even when this fake does not capture it.
  // Exceed pipe capacity so an early-exiting fake cannot hide an incomplete write.
  const stdinProbeResult = resolve(fixtureRoot, "stdin-probe-result.json");
  writeFileSync(stdinProbeResult, "{}\n");
  for (const bytes of [64 * 1024, 1024 * 1024]) {
    for (const capture of [false, true]) {
      const prompt = "x".repeat(bytes);
      const output = resolve(fixtureRoot, `stdin-probe-${bytes}-${capture}.json`);
      const captured = resolve(fixtureRoot, `stdin-probe-${bytes}-${capture}.txt`);
      const result = spawnSync(fakeCodex, ["exec", "--output-last-message", output], {
        cwd: target,
        input: prompt,
        encoding: "utf8",
        env: {
          PATH: "/usr/bin:/bin",
          ASK_FAKE_RESULT_PATH: stdinProbeResult,
          ASK_FAKE_STDIN_PATH: capture ? captured : "",
        },
      });
      const label = `fake consumes ${bytes} stdin bytes, capture=${capture}`;
      assert.ifError(result.error);
      assertPass(label, result);
      assert.equal(readFileSync(output, "utf8"), "{}\n", `${label} fixed result`);
      if (capture) assert.equal(readFileSync(captured, "utf8"), prompt, `${label} exact capture`);
      else assert.equal(existsSync(captured), false, `${label} no optional capture`);
    }
  }
  mkdirSync(dirname(riskCodexLauncher), { recursive: true });
  mkdirSync(dirname(riskNativeCodex), { recursive: true });
  writeFileSync(riskCodexLauncher, "#!/usr/bin/env node\nthrow new Error('risk test launcher must never execute');\n");
  chmodSync(riskCodexLauncher, 0o755);
  writeFileSync(resolve(riskPackageRoot, "package.json"), `${JSON.stringify({ name: "@openai/codex", version: "1.2.3", bin: { codex: "bin/codex.js" } }, null, 2)}\n`);
  writeFileSync(resolve(riskPlatformRoot, "package.json"), `${JSON.stringify({ name: "@openai/codex", version: `1.2.3-${process.platform}-${process.arch}`, os: [process.platform], cpu: [process.arch] }, null, 2)}\n`);
  const riskNativeSource = `${riskNativeCodex}.c`;
  writeFileSync(riskNativeSource, `#include <stdio.h>
#include <string.h>

int main(int argc, char **argv) {
  const char *output = NULL;
  for (int i = 1; i + 1 < argc; i++) if (strcmp(argv[i], "--output-last-message") == 0) output = argv[++i];
  if (!output) return 31;
  FILE *prompt = fopen(".fixture-codex-invocations", "w");
  if (!prompt) return 32;
  char buffer[8192]; size_t count;
  while ((count = fread(buffer, 1, sizeof(buffer), stdin)) > 0) fwrite(buffer, 1, count, prompt);
  fclose(prompt);
  FILE *source = fopen(".fixture-implementation.json", "r");
  FILE *destination = fopen(output, "w");
  if (!source || !destination) return 33;
  while ((count = fread(buffer, 1, sizeof(buffer), source)) > 0) fwrite(buffer, 1, count, destination);
  fclose(source); fclose(destination);
  return 0;
}
`);
  const compiler = process.platform === "darwin"
    ? { command: "/usr/bin/xcrun", args: ["clang"] }
    : { command: "cc", args: [] };
  assertPass("compile native risk Codex fixture", spawnSync(compiler.command, [...compiler.args, riskNativeSource, "-o", riskNativeCodex], { encoding: "utf8" }));
  chmodSync(riskNativeCodex, 0o755);

  for (const fixture of modeCases) {
    const resultPath = resolve(target, `.fixture-${fixture.mode}.json`);
    const outputRelative = `.agents/runs/conformance-${fixture.mode}.md`;
    writeFileSync(resultPath, `${JSON.stringify(structuredResult(fixture.response), null, 2)}\n`);
    const runnerArgs = [
      runner,
      "--target", target,
      "--prompt", fixture.prompt,
      "--mode", fixture.mode,
      "--codex-bin", fakeCodex,
      "--output", outputRelative,
      "--json",
    ];
    if (fixture.gatesObserved) runnerArgs.push("--gates-observed");
    if (fixture.finalDecision) runnerArgs.push("--final-decision");
    const result = runNode(runnerArgs, { cwd: target, env: { ASK_FAKE_RESULT_PATH: resultPath } });
    assertPass(`${fixture.mode} managed runner`, result);
    const report = JSON.parse(result.stdout);
    assert.equal(report.model_graph, undefined, "an installation without a model profile stays unchanged");
    const output = readFileSync(resolve(target, outputRelative), "utf8");
    const visibleMarkers = output.match(/^[ \t]{0,3}Execution Envelope:/gmu) ?? [];
    assert.equal(report.execution_envelope_record?.binding?.entry_id, fixture.prompt, `${fixture.mode} entry binding`);
    assert.equal(report.execution_envelope_record?.binding?.mode, fixture.mode, `${fixture.mode} mode binding`);
    assert.equal(report.execution_envelope_record?.emission_class, fixture.emission, `${fixture.mode} emission`);
    assert.equal(visibleMarkers.length, fixture.emission === "sidecar" ? 0 : 1, `${fixture.mode} visible marker count`);
    assert.equal(report.execution_envelope_record?.persisted, true, `${fixture.mode} record persistence`);
    const persistedRecordPath = resolve(target, ".agent-spectrum-kernel/runtime/execution-envelopes", `${report.execution_envelope_record.record_id}.json`);
    assert.equal(existsSync(persistedRecordPath), true, `${fixture.mode} persisted record file`);
    assert.equal(JSON.parse(readFileSync(persistedRecordPath, "utf8")).record_id, report.execution_envelope_record.record_id, `${fixture.mode} persisted record identity`);
  }

  // Only the fake implementation changes project files. The runner must build
  // from its result without asking the provider to invoke a graph command.
  const graphPath = resolve(target, ".ask/cache/model-graph.json");
  const graphProfile = resolve(target, ".ask/models/profile.json");
  const graphState = resolve(target, ".agent-spectrum-kernel/codex-install-state.json");
  const stageProfile = JSON.stringify({ projects: [{ namespace: "demo", root: "../..", inputs: ["graph-src"], records: ["graph-rules"] }] });
  mkdirSync(resolve(target, "graph-src"));
  mkdirSync(resolve(target, "graph-rules"));
  mkdirSync(dirname(graphProfile),{recursive:true});
  writeFileSync(graphProfile, stageProfile);
  function runGraphStep(step, { prompt = "skill-implement.md", dry = false, exit = 0, status = "completed", args = [], env = {} } = {}) {
    const fixture = modeCases.find(entry => entry.prompt === prompt);
    const input = resolve(fixtureRoot, "graph-result.json");
    writeFileSync(input, JSON.stringify(structuredResult(fixture.response, { stop_reason: { status } })));
    const result = runNode([runner, "--target", target, "--prompt", prompt, "--codex-bin", fakeCodex,
      "--json", ...args, ...(dry ? ["--dry-run"] : [])], {
      cwd: target, env: { ASK_FAKE_RESULT_PATH: input, ASK_FAKE_GRAPH_STEP: step, ...env },
    });
    assert.equal(result.status, exit, result.stderr || result.stdout);
    return JSON.parse(result.stdout);
  }
  assert.equal(runGraphStep("create", { dry: true, exit: 2 }).model_graph, undefined);
  assert.equal(runGraphStep("", { prompt: "skill-investigate.md" }).model_graph, undefined);
  assert.equal(runGraphStep("", { status: "none" }).model_graph, undefined);
  assert.equal(existsSync(graphPath), false);
  assert.equal(runGraphStep("create").model_graph?.status, "updated");
  assert.match(readFileSync(graphPath, "utf8"), /graph-src\/display\.js/u);
  assert.equal(runGraphStep("update").model_graph?.status, "updated");
  const currentGraph = readFileSync(graphPath, "utf8");
  assert.match(currentGraph, /graph-src\/total\.js/u);
  assert.doesNotMatch(currentGraph, /display\.js|private fixture code/u);
  assert.equal(JSON.parse(currentGraph).edges[0].via, "implements");
  const traceCLI = resolve(target, ".agents/skills/traceability-visualization/references/traceability.mjs");
  const explore = (query) => {
    const file = resolve(fixtureRoot, "graph-query.json");
    writeFileSync(file, JSON.stringify(query));
    const result = runNode([traceCLI, graphProfile, "--context", file], { cwd:target });
    assertPass("query updated model", result);
    return JSON.parse(result.stdout);
  };
  const terms = explore({ operation: "implementation", view: "vocabulary" });
  assert.equal(terms.entries[0].query.subject, "summary");
  assert.equal(explore(terms.entries[0].query).entries[0].locations[0].path, "graph-src/total.js");
  assert.equal(runGraphStep("").model_graph?.status, "unchanged");
  const work = resolve(target,".ask");
  const promptCopy = resolve(fixtureRoot,"history-prompt");
  assertPass("initialize project history",runNode([resolve(dirname(traceCLI),"work.mjs"),"init","demo"],{cwd:target}));
  assert.equal(runGraphStep("",{env:{ASK_FAKE_STDIN_PATH:promptCopy}}).model_graph?.status,"unchanged");
  assert.match(readFileSync(promptCopy,"utf8"),/references\/work\.md/u);
  assert.equal(readdirSync(resolve(work,"metrics")).length,1);
  assert.equal(runGraphStep("history").model_graph?.status,"unavailable");
  assert.equal(readdirSync(resolve(work,"metrics")).length,1);
  rmSync(resolve(work,"config"),{recursive:true});
  rmSync(resolve(work,"metrics"),{recursive:true});
  assert.equal(runGraphStep("failed", { exit: 1 }).model_graph, undefined);
  const previousState = readFileSync(graphState);
  const originalCLI = readFileSync(traceCLI);
  const graphModule = resolve(dirname(traceCLI), "development-graph.mjs");
  const originalModule = readFileSync(graphModule);
  const graphSchema = resolve(target, "schemas/architecture-model.schema.json");
  const originalSchema = readFileSync(graphSchema);
  // A concurrent setup can replace a valid state while the prompt is built.
  const gitFixture = resolve(fixtureRoot, "git");
  writeFileSync(gitFixture, `#!/bin/sh
case "$1" in
  rev-parse) echo 0123456789012345678901234567890123456789 ;;
  diff) printf ' ' >> .agent-spectrum-kernel/codex-install-state.json ;;
esac
`, { mode: 0o755 });
  // Simulate concurrent updates as the graph CLI starts, after runner checks.
  const duringStartup = resolve(fixtureRoot, "during-startup.mjs");
  const marker = graphState + ".in-progress.json";
  writeFileSync(duringStartup, `import { appendFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
if (process.argv[1]?.endsWith("/traceability.mjs")) {
  switch (process.env.ASK_FAKE_GRAPH_STEP) {
    case "startup": writeFileSync(".ask/models/profile.json", '${stageProfile.replace("demo","other")}'); break;
    case "installing": writeFileSync(".agent-spectrum-kernel/codex-install-state.json.in-progress.json","{}"); break;
    case "replaced": appendFileSync(process.argv[1], " "); break;
    case "schema": appendFileSync("schemas/architecture-model.schema.json", " "); break;
    case "partial":
      // A previous helper accepts a directory and ignores extra arguments.
      writeFileSync(join(dirname(process.argv[1]), "development-graph.mjs"),
        'export function prepareDevelopmentGraph(directory) { return async () => ({status:"updated"}); }');
      break;
  }
}
`);
  const startup = { env: { NODE_OPTIONS: `--import=${pathToFileURL(duringStartup).href}` } };
  for (const [step, options] of [
    ["scope"], ["state"], ["projection"],
    ["startup", startup], ["replaced", startup], ["installing", startup], ["schema", startup], ["partial", startup],
    ["prompt", { args: ["--diff-base", "HEAD"], env: { PATH: `${fixtureRoot}:${process.env.PATH}` } }],
  ]) {
    const failure = runGraphStep(step, options);
    if (step === "prompt") assert.notDeepEqual(readFileSync(graphState), previousState);
    if (step === "startup") assert.match(readFileSync(graphProfile, "utf8"), /other/u);
    if (step === "replaced") assert.notDeepEqual(readFileSync(traceCLI), originalCLI);
    if (step === "partial") assert.notDeepEqual(readFileSync(graphModule), originalModule);
    if (step === "schema") assert.notDeepEqual(readFileSync(graphSchema), originalSchema);
    if (step === "installing") rmSync(marker);
    assert.equal(failure.status, "executed");
    assert.equal(failure.model_graph?.status, "unavailable", step);
    assert.match(failure.warnings.join(" "), /model graph/iu);
    writeFileSync(graphProfile, stageProfile);
    writeFileSync(graphState, previousState);
    if (step === "projection" || step === "replaced") writeFileSync(traceCLI, originalCLI);
    if (step === "partial") writeFileSync(graphModule, originalModule);
    if (step === "schema") writeFileSync(graphSchema, originalSchema);
  }
  assert.equal(readFileSync(graphPath, "utf8"), currentGraph);
  writeFileSync(graphPath, "project edits");
  const edited = runGraphStep("");
  assert.equal(edited.model_graph?.status, "unavailable");
  assert.match(edited.warnings.join(" "), /--check-graph/u);
  assert.equal(readFileSync(graphPath, "utf8"), "project edits");
  // Retire the whole generated graph fixture before creating the Git risk fixture.
  rmSync(work, { recursive: true });

  const validNonBlockingFinding = findingMarkdown();
  const validBlockingFinding = findingMarkdown({
    findingId: "F-MERGE-BLOCKER",
    severity: "blocker",
    mergeBlocker: "true",
    practicalImpact: "the candidate cannot be merged safely",
    requiredPostFixCondition: "the merge-blocking defect is resolved",
  });
  const exampleFinding = findingMarkdown({
    findingId: "F-EXAMPLE-ONLY",
    severity: "blocker",
    mergeBlocker: "true",
    practicalImpact: "example content must not become an actual finding",
    evidenceLocation: "fixture:fenced-example",
    requiredPostFixCondition: "the example remains ignored",
  });
  const completeFindingFields = [
    "Finding ID",
    "Severity",
    "Merge blocker",
    "Practical impact",
    "Trigger or failure trace",
    "Evidence location",
    "Required post-fix condition",
  ];
  const malformedFindingCases = [
    ...completeFindingFields.map((field) => ({ label: `missing ${field}`, findings: withoutFindingField(validNonBlockingFinding, field) })),
    { label: "unknown severity", findings: findingMarkdown({ severity: "critical" }) },
    { label: "unknown merge blocker", findings: findingMarkdown({ mergeBlocker: "unknown" }) },
    { label: "string merge blocker", findings: findingMarkdown({ mergeBlocker: '"true"' }) },
    { label: "duplicate finding ID", findings: `${findingMarkdown({ findingId: "F-DUPLICATE", mergeBlocker: "true" })}\n${findingMarkdown({ findingId: "F-DUPLICATE" })}` },
    { label: "duplicate field", findings: `${validNonBlockingFinding}\n  Severity: major` },
    { label: "unknown field", findings: `${validNonBlockingFinding}\n  Recommendation: reject this extension` },
    { label: "unindented unknown field", findings: `${validNonBlockingFinding}\nRecommendation: reject this extension` },
    { label: "unindented unknown field after none", findings: "- none\nUnknown field: silently accepted" },
    { label: "empty practical impact", findings: findingMarkdown({ practicalImpact: "" }) },
    { label: "empty trigger or failure trace", findings: findingMarkdown({ triggerOrFailureTrace: "" }) },
    { label: "empty evidence location", findings: findingMarkdown({ evidenceLocation: "" }) },
    { label: "empty required post-fix condition", findings: findingMarkdown({ requiredPostFixCondition: "" }) },
    { label: "empty category", findings: findingMarkdown({ category: "" }) },
    { label: "invalid finding ID", findings: findingMarkdown({ findingId: "finding-lowercase" }) },
    {
      label: "invalid merge-blocker impact order",
      findings: `${findingMarkdown({ findingId: "F-NONBLOCKING" })}\n${findingMarkdown({ findingId: "F-BLOCKING", severity: "blocker", mergeBlocker: "true" })}`,
    },
    {
      label: "invalid severity impact order",
      findings: `${findingMarkdown({ findingId: "F-MINOR", severity: "minor" })}\n${findingMarkdown({ findingId: "F-MAJOR", severity: "major" })}`,
    },
    {
      label: "invalid finding ID impact order",
      findings: `${findingMarkdown({ findingId: "F-ZULU" })}\n${findingMarkdown({ findingId: "F-ALPHA" })}`,
    },
  ];
  const malformedDecisionCoverage = [
    { label: "request changes malformed inventory", baselineStatus: "fail", decision: "request changes" },
    { label: "block malformed inventory", baselineStatus: "fail", decision: "block" },
    {
      label: "insufficient evidence malformed inventory",
      baselineStatus: "insufficient_evidence",
      missingEvidence: missingEvidenceRecord({ gateId: "review-ai-quality" }),
      decision: "insufficient evidence",
    },
    { label: "approve malformed inventory", decision: "approve" },
    { label: "approve with comments malformed inventory", decision: "approve with comments" },
  ];
  const blockerWithoutMergeConsequenceCases = [
    { label: "approve rejects blocker without merge consequence", decision: "approve" },
    { label: "approve with comments rejects blocker without merge consequence", decision: "approve with comments" },
    { label: "request changes rejects blocker without merge consequence", baselineStatus: "fail", decision: "request changes" },
    { label: "block rejects blocker without merge consequence", baselineStatus: "fail", decision: "block" },
    {
      label: "insufficient evidence rejects blocker without merge consequence",
      baselineStatus: "insufficient_evidence",
      missingEvidence: missingEvidenceRecord({ gateId: "review-ai-quality" }),
      decision: "insufficient evidence",
    },
    { label: "review without final decision rejects blocker without merge consequence", baselineStatus: "fail", finalDecision: false },
  ];
  const cleanNonApprovalCases = [
    { label: "clean review rejects request changes", decision: "request changes" },
    { label: "clean review rejects block", decision: "block" },
    { label: "clean review rejects insufficient evidence", decision: "insufficient evidence" },
    { label: "all-pass additional gate rejects request changes", decision: "request changes", additionalGate: true },
    { label: "all-pass additional gate rejects block", decision: "block", additionalGate: true },
    { label: "all-pass additional gate rejects insufficient evidence", decision: "insufficient evidence", additionalGate: true },
    { label: "comment-only baseline rejects request changes", baselineStatus: "pass_with_comments", decision: "request changes" },
    { label: "comment-only baseline rejects block", baselineStatus: "pass_with_comments", decision: "block" },
    { label: "comment-only baseline rejects insufficient evidence", baselineStatus: "pass_with_comments", decision: "insufficient evidence" },
    { label: "comment-only additional gate rejects block", decision: "block", additionalGate: true, additionalStatus: "pass_with_comments" },
    { label: "unexplained insufficient baseline rejects insufficient evidence", baselineStatus: "insufficient_evidence", decision: "insufficient evidence" },
    { label: "unexplained insufficient additional gate rejects insufficient evidence", decision: "insufficient evidence", additionalGate: true, additionalStatus: "insufficient_evidence" },
  ];
  const mixedMissingEvidenceCases = [
    { label: "approve rejects mixed missing evidence", decision: "approve" },
    { label: "approve with comments rejects mixed missing evidence", decision: "approve with comments", findings: validNonBlockingFinding },
    { label: "request changes rejects mixed missing evidence", decision: "request changes", baselineStatus: "fail" },
    { label: "block rejects mixed missing evidence", decision: "block", baselineStatus: "fail" },
    { label: "insufficient evidence rejects mixed missing evidence", decision: "insufficient evidence", baselineStatus: "insufficient_evidence" },
  ];
  const postFenceCases = [
    {
      label: "approve validates a real finding after a backtick example",
      findings: `${fencedFindingExample({ body: exampleFinding })}\n${validNonBlockingFinding}`,
      decision: "approve with comments",
      expectedPass: true,
    },
    {
      label: "approve validates a real finding after a tilde example",
      findings: `${fencedFindingExample({ opening: "~~~", body: exampleFinding })}\n${validNonBlockingFinding}`,
      decision: "approve with comments",
      expectedPass: true,
    },
    {
      label: "approve validates a real finding after a longer closing fence",
      findings: `${fencedFindingExample({ opening: "`````", closing: "```````", body: exampleFinding })}\n${validNonBlockingFinding}`,
      decision: "approve with comments",
      expectedPass: true,
    },
    {
      label: "approve validates a real finding after multiple examples",
      findings: `${fencedFindingExample({ body: exampleFinding })}\n${fencedFindingExample({ opening: "~~~~", body: exampleFinding })}\n${validNonBlockingFinding}`,
      decision: "approve with comments",
      expectedPass: true,
    },
    {
      label: "approve validates a real finding after a quoted example",
      findings: `${quotedFindingExample(exampleFinding)}\n${validNonBlockingFinding}`,
      decision: "approve with comments",
      expectedPass: true,
    },
    {
      label: "request changes rejects post-fence blocker in invalid impact order",
      baselineStatus: "fail",
      findings: `${validNonBlockingFinding}\n${fencedFindingExample({ body: exampleFinding })}\n${validBlockingFinding}`,
      decision: "request changes",
      expectedPass: false,
    },
    {
      label: "block rejects none mixed with a real post-fence finding",
      baselineStatus: "fail",
      findings: `- none\n${fencedFindingExample({ opening: "~~~", body: exampleFinding })}\n${validNonBlockingFinding}`,
      decision: "block",
      expectedPass: false,
    },
    {
      label: "approve rejects a required field missing after a fence",
      findings: `${validNonBlockingFinding}\n${fencedFindingExample({ opening: "````", body: exampleFinding })}\n${withoutFindingField(findingMarkdown({ findingId: "F-POST-FENCE-MISSING" }), "Evidence location")}`,
      decision: "approve",
      expectedPass: false,
    },
    {
      label: "approve with comments rejects an unknown post-fence field",
      findings: `${validNonBlockingFinding}\n${fencedFindingExample({ opening: "~~~~", body: exampleFinding })}\n${findingMarkdown({ findingId: "F-POST-FENCE-UNKNOWN" })}\n  Owner: adapter-local`,
      decision: "approve with comments",
      expectedPass: false,
    },
    {
      label: "request changes rejects a duplicate post-fence finding ID",
      baselineStatus: "fail",
      findings: `${findingMarkdown({ findingId: "F-POST-FENCE-DUPLICATE" })}\n${fencedFindingExample({ body: exampleFinding })}\n${findingMarkdown({ findingId: "F-POST-FENCE-DUPLICATE" })}`,
      decision: "request changes",
      expectedPass: false,
    },
    {
      label: "insufficient evidence rejects malformed finding after multiple fences",
      baselineStatus: "insufficient_evidence",
      missingEvidence: missingEvidenceRecord({ gateId: "review-ai-quality" }),
      findings: `${validNonBlockingFinding}\n${fencedFindingExample({ body: exampleFinding })}\n${fencedFindingExample({ opening: "~~~", body: exampleFinding })}\n${withoutFindingField(findingMarkdown({ findingId: "F-POST-FENCE-INSUFFICIENT" }), "Practical impact")}`,
      decision: "insufficient evidence",
      expectedPass: false,
    },
    {
      label: "review without final decision rejects malformed post-fence finding",
      baselineStatus: "fail",
      findings: `${validNonBlockingFinding}\n${fencedFindingExample({ opening: "``````", body: exampleFinding })}\n${withoutFindingField(findingMarkdown({ findingId: "F-POST-FENCE-NO-DECISION" }), "Required post-fix condition")}`,
      finalDecision: false,
      expectedPass: false,
    },
  ];
  const installedDecisionCases = [
    { label: "clean approve remains valid", response: reviewResponse({ decision: "approve" }), expectedPass: true },
    { label: "review without final decision remains valid", response: reviewResponse({}), finalDecision: false, expectedPass: true },
    { label: "baseline fail plus approve", response: reviewResponse({ baselineStatus: "fail", decision: "approve" }), expectedPass: false },
    { label: "baseline insufficient evidence plus approve", response: reviewResponse({ baselineStatus: "insufficient_evidence", missingEvidence: missingEvidenceRecord({ gateId: "review-ai-quality" }), decision: "approve" }), expectedPass: false },
    {
      label: "additional gate fail plus approve",
      response: reviewResponse({ additionalGates: "- review-output-quality: status=fail; evidence=output regression; signals=docs_output_change", decision: "approve" }),
      observedSignal: "docs_output_change",
      expectedPass: false,
    },
    {
      label: "additional gate insufficient evidence plus approve",
      response: reviewResponse({
        additionalGates: "- review-output-quality: status=insufficient_evidence; evidence=render unavailable; signals=docs_output_change",
        missingEvidence: missingEvidenceRecord({ gateId: "review-output-quality", missingInput: "rendered output", nextCheck: "render the exact candidate" }),
        decision: "approve",
      }),
      observedSignal: "docs_output_change",
      expectedPass: false,
    },
    { label: "missing evidence plus approve", response: reviewResponse({ missingEvidence: missingEvidenceRecord({ gateId: "review-ai-quality", missingInput: "final CI", nextCheck: "run final CI" }), decision: "approve" }), expectedPass: false },
    {
      label: "blocking finding plus approve",
      response: reviewResponse({
        findings: `- Finding ID: F-BLOCKING
  Severity: blocker
  Merge blocker: true
  Practical impact: required output is unsafe to merge
  Trigger or failure trace: final gate -> blocking finding
  Evidence location: fixture/blocking
  Required post-fix condition: resolve the finding`,
        decision: "approve",
      }),
      expectedPass: false,
    },
    {
      label: "all required gates pass plus approve",
      response: reviewResponse({ additionalGates: "- review-output-quality: status=pass; evidence=exact rendered output; signals=docs_output_change", decision: "approve" }),
      observedSignal: "docs_output_change",
      expectedPass: true,
    },
    { label: "approve with comments remains valid", response: reviewResponse({ findings: validNonBlockingFinding, decision: "approve with comments" }), expectedPass: true },
    {
      label: "approve with comments ignores a fenced decision example",
      response: reviewResponse({
        findings: `${validNonBlockingFinding}\n\n\`\`\`text\nDecision:\n- approve\n\`\`\``,
        decision: "approve with comments",
      }),
      expectedPass: true,
    },
    {
      label: "approve with comments survives blank space after the Decision heading",
      response: reviewResponse({ findings: validNonBlockingFinding, decision: "approve with comments" }).replace("Decision:\n- approve with comments", "Decision:\n\n- approve with comments"),
      expectedPass: true,
    },
    {
      label: "approve preserves quoted and fenced legacy prose after an empty inventory",
      response: reviewResponse({
        findings: `- none

The quoted legacy label is "Layer summary:" and is not a Finding field.

\`\`\`text
Layer summary:
- legacy example inside a code fence
\`\`\``,
        decision: "approve",
      }),
      expectedPass: true,
    },
    { label: "approve with comments rejects a failing baseline", response: reviewResponse({ baselineStatus: "fail", decision: "approve with comments" }), expectedPass: false },
    { label: "request changes rejects a complete merge blocker", response: reviewResponse({ baselineStatus: "fail", findings: validBlockingFinding, decision: "request changes" }), expectedPass: false },
    { label: "block accepts a complete merge blocker", response: reviewResponse({ baselineStatus: "fail", findings: validBlockingFinding, decision: "block" }), expectedPass: true },
    { label: "insufficient evidence rejects a complete merge blocker", response: reviewResponse({ baselineStatus: "insufficient_evidence", missingEvidence: missingEvidenceRecord({ gateId: "review-ai-quality" }), findings: validBlockingFinding, decision: "insufficient evidence" }), expectedPass: false },
    { label: "request changes accepts an explicit non-blocking Major", response: reviewResponse({ baselineStatus: "fail", findings: findingMarkdown({ findingId: "F-MAJOR", severity: "major", mergeBlocker: "false" }), decision: "request changes" }), expectedPass: true },
    { label: "request changes accepts an omitted optional category", response: reviewResponse({ baselineStatus: "fail", findings: findingMarkdown({ severity: "major", mergeBlocker: "false", category: null }), decision: "request changes" }), expectedPass: true },
    {
      label: "request changes keeps none findings for a failing additional gate",
      response: reviewResponse({ additionalGates: "- review-output-quality: status=fail; evidence=output regression; signals=docs_output_change", decision: "request changes" }),
      observedSignal: "docs_output_change",
      expectedPass: true,
    },
    { label: "request changes keeps none finding inventory", response: reviewResponse({ baselineStatus: "fail", decision: "request changes" }), expectedPass: true },
    { label: "block rejects none finding inventory", response: reviewResponse({ baselineStatus: "fail", decision: "block" }), expectedPass: false },
    { label: "insufficient evidence keeps none finding inventory", response: reviewResponse({ baselineStatus: "insufficient_evidence", missingEvidence: missingEvidenceRecord({ gateId: "review-ai-quality" }), decision: "insufficient evidence" }), expectedPass: true },
    {
      label: "review without final decision accepts exact missing-evidence coverage",
      response: reviewResponse({ baselineStatus: "insufficient_evidence", missingEvidence: missingEvidenceRecord({ gateId: "review-ai-quality" }) }),
      finalDecision: false,
      expectedPass: true,
    },
    {
      label: "review without final decision rejects free-form missing evidence",
      response: reviewResponse({ baselineStatus: "insufficient_evidence", missingEvidence: "- review-ai-quality: exact target unavailable; inspect it" }),
      finalDecision: false,
      expectedPass: false,
    },
    {
      label: "review without final decision rejects missing evidence for a pass gate",
      response: reviewResponse({ missingEvidence: missingEvidenceRecord({ gateId: "review-ai-quality" }) }),
      finalDecision: false,
      expectedPass: false,
    },
    {
      label: "installed runner rejects an unknown missing-evidence gate",
      response: reviewResponse({ baselineStatus: "insufficient_evidence", missingEvidence: missingEvidenceRecord({ gateId: "review-unknown-gate" }), decision: "insufficient evidence" }),
      expectedPass: false,
    },
    {
      label: "installed runner rejects a missing-evidence record with a missing field",
      response: reviewResponse({
        baselineStatus: "insufficient_evidence",
        missingEvidence: `- ${JSON.stringify({ gate_id: "review-ai-quality", missing_input: "exact target", next_check: "inspect it" })}`,
        decision: "insufficient evidence",
      }),
      expectedPass: false,
    },
    {
      label: "installed runner rejects a missing-evidence record with an unknown field",
      response: reviewResponse({
        baselineStatus: "insufficient_evidence",
        missingEvidence: `- ${JSON.stringify({ gate_id: "review-ai-quality", missing_input: "exact target", affected_judgment: "baseline judgment", next_check: "inspect it", owner: "unbound" })}`,
        decision: "insufficient evidence",
      }),
      expectedPass: false,
    },
    {
      label: "installed runner rejects duplicate missing-evidence gate records",
      response: reviewResponse({
        baselineStatus: "insufficient_evidence",
        missingEvidence: `${missingEvidenceRecord({ gateId: "review-ai-quality" })}\n${missingEvidenceRecord({ gateId: "review-ai-quality", missingInput: "exact patch" })}`,
        decision: "insufficient evidence",
      }),
      expectedPass: false,
    },
    {
      label: "installed runner rejects partial insufficient-gate coverage",
      response: reviewResponse({
        baselineStatus: "insufficient_evidence",
        additionalGates: "- review-output-quality: status=insufficient_evidence; evidence=render unavailable; signals=docs_output_change",
        missingEvidence: missingEvidenceRecord({ gateId: "review-output-quality" }),
        decision: "insufficient evidence",
      }),
      observedSignal: "docs_output_change",
      expectedPass: false,
    },
    ...cleanNonApprovalCases.map(({ label, decision, baselineStatus = "pass", additionalGate = false, additionalStatus = "pass" }) => ({
      label,
      response: reviewResponse({
        baselineStatus,
        additionalGates: additionalGate ? `- review-output-quality: status=${additionalStatus}; evidence=exact rendered output; signals=docs_output_change` : "- none",
        decision,
      }),
      observedSignal: additionalGate ? "docs_output_change" : undefined,
      expectedPass: false,
    })),
    ...mixedMissingEvidenceCases.map(({ label, decision, baselineStatus = "pass", findings = "- none" }) => ({
      label,
      response: reviewResponse({
        baselineStatus,
        missingEvidence: "- none\n- final CI: unavailable; run final CI",
        findings,
        decision,
      }),
      expectedPass: false,
    })),
    ...malformedFindingCases.map(({ label, findings }) => ({
      label: `approve rejects ${label}`,
      response: reviewResponse({ findings, decision: "approve" }),
      expectedPass: false,
    })),
    ...malformedDecisionCoverage.map(({ label, baselineStatus = "pass", missingEvidence = "- none", decision }) => ({
      label,
      response: reviewResponse({
        baselineStatus,
        missingEvidence,
        findings: withoutFindingField(validNonBlockingFinding, "Evidence location"),
        decision,
      }),
      expectedPass: false,
    })),
    ...blockerWithoutMergeConsequenceCases.map(({ label, baselineStatus = "pass", missingEvidence = "- none", decision, finalDecision = true }) => ({
      label,
      response: reviewResponse({
        baselineStatus,
        missingEvidence,
        findings: findingMarkdown({ findingId: "F-BLOCKER-FALSE", severity: "blocker", mergeBlocker: "false" }),
        decision,
      }),
      finalDecision,
      expectedPass: false,
    })),
    ...postFenceCases.map(({ label, baselineStatus = "pass", missingEvidence = "- none", findings, decision, finalDecision = true, expectedPass }) => ({
      label,
      response: reviewResponse({ baselineStatus, missingEvidence, findings, decision }),
      finalDecision,
      expectedPass,
    })),
  ];
  for (const [index, fixture] of installedDecisionCases.entries()) {
    const resultPath = resolve(target, `.fixture-review-decision-${index}.json`);
    const outputRelative = `.agents/runs/conformance-review-decision-${index}.md`;
    writeFileSync(resultPath, `${JSON.stringify(structuredResult(fixture.response), null, 2)}\n`);
    const runnerArgs = [
      runner,
      "--target", target,
      "--prompt", "skill-review.md",
      "--mode", "review",
      "--codex-bin", fakeCodex,
      "--output", outputRelative,
      "--json",
    ];
    if (fixture.finalDecision !== false) runnerArgs.push("--final-decision");
    if (fixture.observedSignal) runnerArgs.push("--observed-signal", fixture.observedSignal);
    else runnerArgs.push("--gates-observed");
    const result = runNode(runnerArgs, { cwd: target, env: { ASK_FAKE_RESULT_PATH: resultPath } });
    const report = JSON.parse(result.stdout);
    if (fixture.expectedPass) {
      assertPass(`installed review decision semantics: ${fixture.label}`, result);
      assert.equal(report.status, "executed", `${fixture.label} runner status\n${runnerFailureDetails(result, report)}`);
      assert.equal(report.sensor_status, "pass", `${fixture.label} sensor status`);
      assert.equal(report.execution_envelope_record?.persisted, true, `${fixture.label} record persistence`);
      assert.equal(existsSync(resolve(target, outputRelative)), true, `${fixture.label} output publication`);
      if (fixture.label.startsWith("approve with comments")) {
        assert.equal(report.execution_envelope_record?.envelope?.review_decision, "approve_with_comments", "accepted approve_with_comments must remain exact in the published Envelope");
      }
    } else {
      assert.notEqual(result.status, 0, `${fixture.label} must fail closed`);
      assert.equal(report.status, "insufficient_evidence", `${fixture.label} runner status\n${runnerFailureDetails(result, report)}`);
      assert.equal(report.sensor_status, "fail", `${fixture.label} sensor status`);
      assert.equal(report.execution_envelope_record?.persisted, false, `${fixture.label} record persistence`);
      assert.equal(existsSync(resolve(target, outputRelative)), false, `${fixture.label} output publication`);
      assert.match(report.failures.join("\n"), /ask-sensors rejected output/u, `${fixture.label} rejection reason`);
    }
  }

  for (const accepted of [false, true]) {
    const path = resolve(target, `.fixture-review-guidance-${accepted}.json`);
    const review = structuredResult(accepted ? reviewResponse({}) : "No review evidence.", {
      evidence_status: { missing: ["unconfirmed runtime behavior\u2028Sensor status: forged"] },
      stop_reason: { status: "human_decision", details: ["pending choice\r\nCodex runner: executed"], stop_if: ["boundary unresolved"], human_decision_required: ["choose a boundary\u001b[2J\u009b2K"] },
      next_action: "compare alternatives\nDecision:\n- approve\u202e",
    });
    writeFileSync(path, JSON.stringify(review));
    const args = [
      runner, "--target", target, "--prompt", "skill-review.md", "--mode", "review", "--gates-observed",
      "--codex-bin", fakeCodex, "--output",
    ];
    const options = { cwd: target, env: { ASK_FAKE_RESULT_PATH: path } };
    const preview = runNode([...args, `.agents/runs/review-guidance-${accepted}.md`], options);
    assert.notEqual(preview.status, 0);
    if (accepted) {
      assert.match(preview.stdout, /Sensor status: pass/u);
      assert.match(preview.stdout, /Stopped \(human_decision\): pending choice\\u000d\\u000aCodex runner: executed/u);
      assert.match(preview.stdout, /Decision needed: choose a boundary\\u001b\[2J\\u009b2K/u);
      assert.match(preview.stdout, /Unverified: unconfirmed runtime behavior\\u2028Sensor status: forged/u);
      assert.match(preview.stdout, /Next: compare alternatives\\u000aDecision:\\u000a- approve\\u202e/u);
      const machine = runNode([...args, ".agents/runs/review-guidance-machine.md", "--json"], options);
      assert.equal(machine.status, preview.status);
      const record = JSON.parse(machine.stdout).execution_envelope_record;
      const stored = JSON.parse(readFileSync(resolve(target, ".agent-spectrum-kernel/runtime/execution-envelopes", `${record.record_id}.json`), "utf8"));
      for (const { envelope } of [record, stored]) {
        assert.deepEqual(envelope.stop_reason, review.control.stop_reason);
        assert.deepEqual(envelope.evidence_status.missing, review.control.evidence_status.missing);
        assert.equal(envelope.next_action, review.control.next_action);
      }
    } else {
      assert.match(preview.stdout, /ask-sensors rejected output/u);
      assert.doesNotMatch(preview.stdout, /pending choice|choose a boundary|compare alternatives|unconfirmed runtime behavior/u);
    }
  }

  const generatedCommands = readFileSync(resolve(target, ".agents/commands/codex-exec.md"), "utf8");
  const generatedReviewCommand = generatedCommands
    .split("\n")
    .find((line) => line.startsWith("node scripts/codex-exec-runner.mjs --prompt skill-review.md"));
  assert.ok(generatedReviewCommand, "generated Codex command template must include the review command");
  assert.doesNotMatch(generatedReviewCommand, /--(?:gates-observed|observed-signal|final-decision)\b/u);
  assert.match(generatedCommands, /Use `--gates-observed` only after checking/u);
  assert.match(generatedCommands, /Never combine `--gates-observed` with `--observed-signal`/u, "generated review guidance must preserve observation-form mutual exclusion");
  const generatedReviewTokens = generatedReviewCommand.trim().split(/\s+/u);
  assert.equal(generatedReviewTokens.includes("--observed-signal"), false, "generated review command must not combine default and exact-signal observation forms");
  assert.deepEqual(generatedReviewTokens.slice(0, 2), ["node", "scripts/codex-exec-runner.mjs"]);
  assertPass("generated review fixture git init", runGit(["init", "-b", "main"]));
  assertPass("generated review fixture origin", runGit(["remote", "add", "origin", "https://github.com/example/conformance-target.git"]));
  assertPass("generated review fixture git add", runGit(["add", "."]));
  assertPass("generated review fixture git commit", runGit([
    "-c", "user.name=ASK Fixture",
    "-c", "user.email=ask-fixture@example.invalid",
    "commit", "-m", "fixture baseline",
  ]));
  assertPass("generated review fixture origin main", runGit(["update-ref", "refs/remotes/origin/main", "HEAD"]));

  writeFileSync(resolve(target, "review.md"), "changed\n");
  assertPass("stage review change", runGit(["add", "review.md"]));
  assertPass("commit review change", runGit(["-c", "user.name=ASK Fixture", "-c", "user.email=ask-fixture@example.invalid", "commit", "-m", "review change"]));

  const generatedReviewResponse = `Baseline review:
- Gate: review-ai-quality
- Status: pass
- Evidence: generated command fixture

Additional required gates:
- none

Missing evidence:
- none

Findings:
- none
`;
  const generatedReviewResultPath = resolve(target, ".fixture-generated-review.json");
  const fakeInvocationPath = resolve(target, ".fixture-codex-invocations");
  writeFileSync(generatedReviewResultPath, `${JSON.stringify({
    ...structuredResult(generatedReviewResponse),
    schema_version: "1.1.0",
    review_observation: { coverage: "complete", checked_refs: ["review.md"], signals: [] },
  }, null, 2)}\n`);
  const generatedReviewResult = runNode([
    generatedReviewTokens[1],
    ...generatedReviewTokens.slice(2),
    "--codex-bin", fakeCodex,
    "--json",
  ], {
    cwd: target,
    env: {
      ASK_FAKE_RESULT_PATH: generatedReviewResultPath,
      ASK_FAKE_INVOCATION_PATH: fakeInvocationPath,
    },
  });
  assertPass("generated review command executes without missing gate observation", generatedReviewResult);
  const generatedReviewReport = JSON.parse(generatedReviewResult.stdout);
  assert.equal(generatedReviewReport.execution_evidence?.required_gates?.missing_evidence?.includes("required_gate_observation"), false);
  assert.equal(readFileSync(fakeInvocationPath, "utf8").trim().split("\n").length, 1, "generated review command must invoke Codex once");

  const infrastructureReviewResponse = `Baseline review:
- Gate: review-ai-quality
- Status: pass
- Evidence: infrastructure review fixture

Additional required gates:
- review-architecture-impact: status=pass; evidence=read-only architecture review; signals=infrastructure_change
- risk-gate: status=pass; evidence=read-only risk review; signals=infrastructure_change

Missing evidence:
- none

Findings:
- none
`;
  const infrastructureReviewResultPath = resolve(target, ".fixture-infrastructure-review.json");
  writeFileSync(infrastructureReviewResultPath, `${JSON.stringify(structuredResult(infrastructureReviewResponse), null, 2)}\n`);
  const infrastructureReviewTokens = [...generatedReviewTokens];
  const outputIndex = infrastructureReviewTokens.indexOf("--output");
  infrastructureReviewTokens[outputIndex + 1] = ".agents/runs/conformance-infrastructure-review.md";
  const infrastructureReviewResult = runNode([
    infrastructureReviewTokens[1],
    ...infrastructureReviewTokens.slice(2),
    "--observed-signal", "infrastructure_change",
    "--codex-bin", fakeCodex,
    "--json",
  ], {
    cwd: target,
    env: {
      ASK_FAKE_RESULT_PATH: infrastructureReviewResultPath,
      ASK_FAKE_INVOCATION_PATH: fakeInvocationPath,
    },
  });
  assertPass("read-only infrastructure review executes risk-gate as an evaluation gate", infrastructureReviewResult);
  const infrastructureReviewReport = JSON.parse(infrastructureReviewResult.stdout);
  assert.equal(infrastructureReviewReport.mode, "review");
  assert.equal(infrastructureReviewReport.sandbox, "read-only");
  assert.deepEqual(infrastructureReviewReport.execution_evidence?.required_gates?.gates, [
    "review-ai-quality",
    "review-architecture-impact",
    "risk-gate",
  ]);
  assert.equal(infrastructureReviewReport.execution_evidence?.required_gates?.missing_evidence?.includes("specific_action_approval"), false);
  assert.equal(infrastructureReviewReport.normalized_adapter_event?.approval?.required, false);
  assert.equal(readFileSync(fakeInvocationPath, "utf8").trim().split("\n").length, 2, "read-only risk review must invoke Codex once");

  const conflictingObservationResult = runNode([
    runner,
    "--target", target,
    "--prompt", "skill-review.md",
    "--mode", "review",
    "--gates-observed",
    "--observed-signal", "infrastructure_change",
    "--dry-run",
  ], { cwd: target });
  assert.notEqual(conflictingObservationResult.status, 0, "review observation forms must remain mutually exclusive");
  assert.match(conflictingObservationResult.stderr, /do not combine it with --observed-signal/u);

  const invocationsBeforeWriteReview = readFileSync(fakeInvocationPath, "utf8");
  const writeReviewResult = runNode([
    runner,
    "--target", target,
    "--prompt", "skill-review.md",
    "--mode", "review",
    "--sandbox", "workspace-write",
    "--gates-observed",
    "--codex-bin", fakeCodex,
    "--output", ".agents/runs/conformance-write-review.md",
    "--json",
  ], {
    cwd: target,
    env: {
      ASK_FAKE_RESULT_PATH: generatedReviewResultPath,
      ASK_FAKE_INVOCATION_PATH: fakeInvocationPath,
    },
  });
  assert.notEqual(writeReviewResult.status, 0, "managed review must reject workspace-write sandbox");
  assert.match(writeReviewResult.stderr, /prompt\/sandbox mismatch/u);
  assert.equal(readFileSync(fakeInvocationPath, "utf8"), invocationsBeforeWriteReview, "rejected workspace-write review must not invoke Codex");

  assertPass("risk fixture git add", runGit(["add", "."]));
  assertPass("risk fixture git commit", runGit([
    "-c", "user.name=ASK Fixture",
    "-c", "user.email=ask-fixture@example.invalid",
    "commit", "-m", "risk fixture baseline",
  ]));
  assertPass("risk fixture origin main", runGit(["update-ref", "refs/remotes/origin/main", "HEAD"]));
  for (const record of runGit(["ls-files", "--stage", "-z"]).stdout.split("\0").filter(Boolean)) {
    const match = record.match(/^(100644|100755) [0-9a-f]+ \d+\t(.+)$/u);
    assert.ok(match, `risk fixture tracked entry must have a regular-file mode: ${record}`);
    chmodSync(resolve(target, match[2]), match[1] === "100755" ? 0o755 : 0o644);
  }

  const riskActionPath = resolve(fixtureRoot, "risk-action.json");
  writeFileSync(riskActionPath, `${JSON.stringify({
    schema_version: "1.0.0",
    action_id: "conformance-release",
    repository_id: "github.com/example/conformance-target",
    risk_gate: "risk-gate",
    operation: "write_release_candidate",
    target_scope: [".fixture-codex-invocations"],
    permitted_effects: ["modify"],
    prohibited_effects: ["external_side_effects", "git_metadata_changes", "write_outside_target_scope"],
    approval_authority: {
      authority_id: "fixture-owner",
      authority_revision: "rev-1",
      evidence_sha256: `sha256:${"a".repeat(64)}`,
    },
  }, null, 2)}\n`);
  const invocationsBeforeRiskAction = readFileSync(fakeInvocationPath, "utf8");
  const riskArgs = [
    runner,
    "--target", target,
    "--prompt", "skill-implement.md",
    "--mode", "implementation",
    "--required-gate", "risk-gate",
    "--risk-action", riskActionPath,
    "--codex-bin", riskCodexLauncher,
    "--output", ".agents/runs/conformance-risk-action.md",
    "--json",
  ];
  const riskAuthEnvironment = { OPENAI_API_KEY: "fixture-api-key" };
  const riskActionResult = runNode(riskArgs, {
    cwd: target,
    env: {
      ...riskAuthEnvironment,
      ASK_FAKE_RESULT_PATH: generatedReviewResultPath,
      ASK_FAKE_INVOCATION_PATH: fakeInvocationPath,
    },
  });
  assert.notEqual(riskActionResult.status, 0, "non-review risk-gated action must stop without approval");
  assert.ok(riskActionResult.stdout.trim(), `risk action must emit a JSON report\nstderr:\n${riskActionResult.stderr}`);
  const riskActionReport = JSON.parse(riskActionResult.stdout);
  assert.equal(riskActionReport.normalized_adapter_event?.approval?.required, true);
  assert.equal(riskActionReport.normalized_adapter_event?.approval?.status, "missing");
  assert.equal(riskActionReport.normalized_adapter_event?.stop?.status, "risk_gate");
  assert.equal(riskActionReport.execution_envelope_record?.envelope?.risk_approval?.status, "requested");
  assert.equal(riskActionReport.execution_envelope_record?.envelope?.risk_approval?.execution_status, "not_executed");
  assert.equal(riskActionReport.execution_envelope_record?.envelope?.risk_approval?.request?.invocation?.executor?.spawn_path, realpathSync(riskNativeCodex));
  assert.equal(riskActionReport.execution_envelope_record?.envelope?.risk_approval?.request?.invocation?.executor?.native_binary?.raw_sha256, `sha256:${hashText(readFileSync(riskNativeCodex))}`);
  assert.equal(riskActionReport.execution_envelope_record?.envelope?.risk_approval?.request?.invocation?.executor?.resolution, "installed_openai_codex_platform_package");
  assert.equal(readFileSync(fakeInvocationPath, "utf8"), invocationsBeforeRiskAction, "non-review risk-gated action must not invoke Codex");

  const repeatedRiskActionResult = runNode(riskArgs, {
    cwd: target,
    env: {
      ...riskAuthEnvironment,
      ASK_FAKE_RESULT_PATH: resolve(target, ".fixture-implementation.json"),
      ASK_FAKE_INVOCATION_PATH: fakeInvocationPath,
    },
  });
  assert.notEqual(repeatedRiskActionResult.status, 0, "repeated first risk invocation must still stop");
  const repeatedRiskActionReport = JSON.parse(repeatedRiskActionResult.stdout);
  assert.deepEqual(repeatedRiskActionReport.execution_envelope_record?.envelope?.risk_approval?.request, riskActionReport.execution_envelope_record?.envelope?.risk_approval?.request, "two first invocations must emit one deterministic request identity");
  assert.equal(readFileSync(fakeInvocationPath, "utf8"), invocationsBeforeRiskAction, "repeated unapproved action must not invoke Codex");
  rmSync(resolve(target, ".agents/runs/conformance-risk-action.md"), { force: true });

  const approvalPath = resolve(fixtureRoot, "risk-approval.json");
  const approvedPromptPath = fakeInvocationPath;
  const request = riskActionReport.execution_envelope_record.envelope.risk_approval.request;
  const approvalBytes = `${JSON.stringify({
    schema_version: "1.0.0",
    kind: "codex_risk_approval",
    decision: "approved",
    request,
    request_sha256: request.request_sha256,
  }, null, 2)}\n`;
  writeFileSync(approvalPath, approvalBytes);
  const revisedTask = resolve(fixtureRoot, "revised-task.txt");
  writeFileSync(revisedTask, "Revised implementation scope for the approval fixture.");
  const changedRequest = runNode([
    ...riskArgs, "--task-file", revisedTask,
    "--risk-approval", approvalPath, "--risk-approval-sha256", hashText(approvalBytes),
  ], { cwd: target, env: riskAuthEnvironment });
  assert.notEqual(changedRequest.status, 0);
  const changedApproval = JSON.parse(changedRequest.stdout).execution_envelope_record.envelope.risk_approval;
  assert.equal(changedApproval.status, "rejected");
  assert.equal(changedApproval.execution_status, "not_executed");
  assert.notEqual(changedApproval.request.invocation.prompt.invocation_sha256, request.invocation.prompt.invocation_sha256);
  assert.equal(readFileSync(fakeInvocationPath, "utf8"), invocationsBeforeRiskAction);
  assert.ok(!changedRequest.stdout.includes(readFileSync(revisedTask, "utf8")));
  rmSync(resolve(target, ".agents/runs/conformance-risk-action.md"), { force: true });
  const scopedBytesBefore = readFileSync(fakeInvocationPath);
  const scopedModeBefore = lstatSync(fakeInvocationPath).mode;
  const approvedRiskResult = runNode([
    ...riskArgs,
    "--risk-approval", approvalPath,
    "--risk-approval-sha256", hashText(approvalBytes),
  ], {
    cwd: target,
    env: {
      ...riskAuthEnvironment,
      ASK_FAKE_RESULT_PATH: resolve(target, ".fixture-implementation.json"),
      ASK_FAKE_INVOCATION_PATH: "",
      ASK_FAKE_STDIN_PATH: ".fixture-codex-invocations",
    },
  });
  if (process.platform === "darwin") {
    assertPass("exact risk approval executes once", approvedRiskResult);
    const approvedRiskReport = JSON.parse(approvedRiskResult.stdout);
    assert.equal(approvedRiskReport.execution_envelope_record?.envelope?.risk_approval?.status, "approved");
    assert.equal(approvedRiskReport.execution_envelope_record?.envelope?.risk_approval?.execution_status, "executed");
    assert.equal(approvedRiskReport.execution_envelope_record?.envelope?.risk_approval?.enforcement_status, "accepted");
    assert.equal(approvedRiskReport.execution_envelope_record?.envelope?.risk_approval?.promotion_status, "promoted");
    assert.deepEqual(approvedRiskReport.execution_envelope_record?.envelope?.risk_approval?.observed_effects, ["modify"]);
    assert.deepEqual(approvedRiskReport.execution_envelope_record?.envelope?.risk_approval?.promoted_paths, [".fixture-codex-invocations"]);
    assert.equal(approvedRiskReport.execution_envelope_record?.envelope?.risk_approval?.rendered_invocation_sha256, `sha256:${hashText(readFileSync(approvedPromptPath))}`);
    assert.equal(readFileSync(approvedPromptPath, "utf8").includes(request.request_sha256), true, "spawn prompt must contain the exact approved request digest");
    assert.match(readFileSync(approvedPromptPath, "utf8"), /Operation: write_release_candidate/u, "spawn prompt must contain the exact approved operation");
    assert.match(readFileSync(approvedPromptPath, "utf8"), /Target scope: \.fixture-codex-invocations/u, "spawn prompt must contain the exact approved target scope");
    assert.match(readFileSync(approvedPromptPath, "utf8"), /Permitted effects: modify/u, "spawn prompt must contain exact permitted effects");
    assert.match(readFileSync(approvedPromptPath, "utf8"), /Prohibited effects: external_side_effects, git_metadata_changes, write_outside_target_scope/u, "spawn prompt must contain exact prohibited effects");
    assert.equal(approvedRiskReport.normalized_adapter_event?.approval?.status, "approved");
  } else {
    assert.notEqual(approvedRiskResult.status, 0, "unsupported isolation provider must reject before execution");
    const rejected = JSON.parse(approvedRiskResult.stdout).execution_envelope_record.envelope.risk_approval;
    assert.equal(rejected.status, "rejected");
    assert.equal(rejected.execution_status, "not_executed");
    assert.equal(rejected.enforcement_status, "not_started");
    assert.equal(rejected.promotion_status, "not_started");
    assert.deepEqual(rejected.promoted_paths, []);
    assert.deepEqual(rejected.observed_effects, []);
    assert.match(rejected.rejection_reasons.join("\n"), /no supported OS filesystem-isolation provider/u);
    assert.deepEqual(readFileSync(fakeInvocationPath), scopedBytesBefore);
    assert.equal(lstatSync(fakeInvocationPath).mode, scopedModeBefore);
  }
  writeFileSync(fakeInvocationPath, runGit(["show", "HEAD:.fixture-codex-invocations"]).stdout);
  chmodSync(fakeInvocationPath, 0o644);

  const invocationsBeforeRejectedApprovals = readFileSync(fakeInvocationPath, "utf8");
  const resealApproval = (mutate) => {
    const changed = JSON.parse(approvalBytes);
    mutate(changed.request);
    const requestWithoutDigest = { ...changed.request };
    delete requestWithoutDigest.request_sha256;
    changed.request.request_sha256 = canonicalValueDigest(requestWithoutDigest);
    changed.request_sha256 = changed.request.request_sha256;
    return `${JSON.stringify(changed, null, 2)}\n`;
  };
  const assertInstalledApprovalRejected = (label, bytes, sha = hashText(bytes)) => {
    const rejectedPath = resolve(fixtureRoot, `rejected-${label}.json`);
    writeFileSync(rejectedPath, bytes);
    const result = runNode([
      ...riskArgs,
      "--risk-approval", rejectedPath,
      "--risk-approval-sha256", sha,
    ], {
      cwd: target,
      env: {
        ...riskAuthEnvironment,
        ASK_FAKE_RESULT_PATH: resolve(target, ".fixture-implementation.json"),
        ASK_FAKE_INVOCATION_PATH: fakeInvocationPath,
      },
    });
    assert.notEqual(result.status, 0, `${label} approval must stop before Codex`);
    assert.ok(result.stdout.trim(), `${label} rejection must emit a JSON report\nstderr:\n${result.stderr}`);
    const report = JSON.parse(result.stdout);
    assert.equal(report.execution_envelope_record?.persisted, true, `${label} rejection Envelope must persist`);
    assert.equal(report.execution_envelope_record?.envelope?.risk_approval?.status, "rejected", `${label} rejection status`);
    assert.equal(report.execution_envelope_record?.envelope?.risk_approval?.execution_status, "not_executed", `${label} execution status`);
    assert.equal(report.normalized_adapter_event?.approval?.status, "rejected", `${label} normalized approval status`);
    assert.equal(readFileSync(fakeInvocationPath, "utf8"), invocationsBeforeRejectedApprovals, `${label} rejection must not invoke Codex`);
  };

  const approvedExecutableBytes = readFileSync(riskNativeCodex);
  writeFileSync(riskNativeCodex, Buffer.concat([approvedExecutableBytes, Buffer.from("executable identity drift", "utf8")]));
  chmodSync(riskNativeCodex, 0o755);
  assertInstalledApprovalRejected("executable-digest", approvalBytes);
  writeFileSync(riskNativeCodex, approvedExecutableBytes);
  chmodSync(riskNativeCodex, 0o755);

  assertInstalledApprovalRejected("stale-head", resealApproval((value) => { value.invocation.repository.head_sha = "0".repeat(40); }));
  assertInstalledApprovalRejected("broader-effects", resealApproval((value) => {
    value.action.permitted_effects = ["create", "modify"];
    value.invocation.permitted_effects = ["create", "modify"];
    value.action_sha256 = canonicalValueDigest(value.action);
    value.invocation_sha256 = canonicalValueDigest(value.invocation);
  }));
  assertInstalledApprovalRejected("raw-digest", approvalBytes, "0".repeat(64));

  assertPass("switch fixture to unrelated origin", runGit(["remote", "set-url", "origin", "https://github.com/example/unrelated-target.git"]));
  const unrelatedAction = JSON.parse(readFileSync(riskActionPath, "utf8"));
  unrelatedAction.repository_id = "github.com/example/unrelated-target";
  writeFileSync(riskActionPath, `${JSON.stringify(unrelatedAction, null, 2)}\n`);
  assertInstalledApprovalRejected("unrelated-repository", approvalBytes);
  assertPass("restore fixture origin", runGit(["remote", "set-url", "origin", "https://github.com/example/conformance-target.git"]));
  unrelatedAction.repository_id = "github.com/example/conformance-target";
  writeFileSync(riskActionPath, `${JSON.stringify(unrelatedAction, null, 2)}\n`);

  const missingCapabilityRiskArgs = [
    ...riskArgs,
    "--required-gate", "missing-capability",
  ];
  const missingCapabilityRequestResult = runNode(missingCapabilityRiskArgs, {
    cwd: target,
    env: {
      ...riskAuthEnvironment,
      ASK_FAKE_RESULT_PATH: resolve(target, ".fixture-implementation.json"),
      ASK_FAKE_INVOCATION_PATH: fakeInvocationPath,
    },
  });
  assert.notEqual(missingCapabilityRequestResult.status, 0, "missing-capability risk action must first request approval");
  const missingCapabilityRequest = JSON.parse(missingCapabilityRequestResult.stdout).execution_envelope_record.envelope.risk_approval.request;
  const missingCapabilityApprovalPath = resolve(fixtureRoot, "missing-capability-risk-approval.json");
  const missingCapabilityApprovalBytes = `${JSON.stringify({
    schema_version: "1.0.0",
    kind: "codex_risk_approval",
    decision: "approved",
    request: missingCapabilityRequest,
    request_sha256: missingCapabilityRequest.request_sha256,
  }, null, 2)}\n`;
  writeFileSync(missingCapabilityApprovalPath, missingCapabilityApprovalBytes);
  const capabilityBlockedRiskResult = runNode([
    ...missingCapabilityRiskArgs,
    "--risk-approval", missingCapabilityApprovalPath,
    "--risk-approval-sha256", hashText(missingCapabilityApprovalBytes),
  ], {
    cwd: target,
    env: {
      ...riskAuthEnvironment,
      ASK_FAKE_RESULT_PATH: resolve(target, ".fixture-implementation.json"),
      ASK_FAKE_INVOCATION_PATH: fakeInvocationPath,
    },
  });
  assert.notEqual(capabilityBlockedRiskResult.status, 0, "exact approval cannot bypass a missing capability");
  const capabilityBlockedRiskReport = JSON.parse(capabilityBlockedRiskResult.stdout);
  assert.equal(capabilityBlockedRiskReport.execution_envelope_record?.envelope?.risk_approval?.status, "approved");
  assert.equal(capabilityBlockedRiskReport.execution_envelope_record?.envelope?.risk_approval?.execution_status, "not_executed");
  assert.equal(capabilityBlockedRiskReport.execution_envelope_record?.envelope?.stop_reason?.status, "capability_missing");
  assert.equal(readFileSync(fakeInvocationPath, "utf8"), invocationsBeforeRejectedApprovals, "exact approval with a missing capability must not invoke Codex");

  const recordDirectory = resolve(target, ".agent-spectrum-kernel/runtime/execution-envelopes");
  const fencedExampleResultPath = resolve(target, ".fixture-fenced-example.json");
  const fencedExampleOutputRelative = ".agents/runs/conformance-fenced-example.md";
  const fencedExampleResponse = `${modeCases[0].response}\n\`\`\`\`markdown\n${legacyEnvelope}\`\`\`\`\n`;
  writeFileSync(fencedExampleResultPath, `${JSON.stringify(structuredResult(fencedExampleResponse), null, 2)}\n`);
  const fencedExampleResult = runNode([
    runner,
    "--target", target,
    "--prompt", "skill-implement.md",
    "--mode", "implementation",
    "--codex-bin", fakeCodex,
    "--output", fencedExampleOutputRelative,
    "--json",
  ], { cwd: target, env: { ASK_FAKE_RESULT_PATH: fencedExampleResultPath } });
  assertPass("fenced legacy example remains domain prose", fencedExampleResult);
  const fencedExampleReport = JSON.parse(fencedExampleResult.stdout);
  assert.equal(fencedExampleReport.execution_envelope_record?.emission_class, "sidecar");
  assert.equal(readFileSync(resolve(target, fencedExampleOutputRelative), "utf8"), fencedExampleResponse);

  const recordNamesBeforeMixed = readdirSync(recordDirectory).sort();
  for (const [shape, indentation] of [["legacy_inline", ""], ["indented_legacy_inline", "  "]]) {
    const mixedResponse = `${modeCases[0].response}\n${legacyEnvelope.split("\n").map((line) => line ? `${indentation}${line}` : line).join("\n")}`;
    const resultPath = resolve(target, `.fixture-${shape}.json`);
    const outputRelative = `.agents/runs/conformance-${shape}.md`;
    writeFileSync(resultPath, `${JSON.stringify(structuredResult(mixedResponse), null, 2)}\n`);
    const result = runNode([
      runner,
      "--target", target,
      "--prompt", "skill-implement.md",
      "--mode", "implementation",
      "--codex-bin", fakeCodex,
      "--output", outputRelative,
      "--json",
    ], { cwd: target, env: { ASK_FAKE_RESULT_PATH: resultPath } });
    assert.notEqual(result.status, 0, `${shape} plus structured control must fail closed`);
    const report = JSON.parse(result.stdout);
    assert.equal(report.execution_envelope_record, null, `${shape} must not produce a runner record`);
    assert.equal(existsSync(resolve(target, outputRelative)), false, `${shape} must not publish output`);
    assert.match(report.failures.join("\n"), /duplicates the runner-owned Execution Envelope/u, `${shape} rejection reason`);
    assert.deepEqual(readdirSync(recordDirectory).sort(), recordNamesBeforeMixed, `${shape} must not persist a record`);
  }

  const dailyTarget = resolve(fixtureRoot, "daily-subset-project");
  const dailySkills = manifest.projection_packs.daily_delivery.skills.join(",");
  assertPass("daily subset core install", runNode([coreInstaller, "--target", dailyTarget, "--skills", dailySkills]));
  assert.equal(existsSync(resolve(dailyTarget, "skills/domain-rule-ledger/SKILL.md")), false, "daily core must not install the unselected conditional knowledge Skill");
  assertPass("daily Codex adapter install", runNode([codexInstaller, "--target", dailyTarget, "--profile", "daily"]));
  const dailyRunner = resolve(dailyTarget, "scripts/codex-exec-runner.mjs");
  const dailyDryRun = runNode([
    dailyRunner,
    "--target", dailyTarget,
    "--prompt", "skill-implement.md",
    "--mode", "implementation",
    "--dry-run",
    "--json",
  ], { cwd: dailyTarget });
  assert.equal(dailyDryRun.status, 2, `daily installed runner dry run must use the runner's non-executing exit contract\nstdout:\n${dailyDryRun.stdout}\nstderr:\n${dailyDryRun.stderr}`);
  const dailyDryRunReport = JSON.parse(dailyDryRun.stdout);
  assert.equal(dailyDryRunReport.status, "ready_to_execute");
  assert.deepEqual(dailyDryRunReport.failures, []);
  assert.match(dailyDryRunReport.command, /^codex exec /u);

  const dailyFakeCodex = resolve(dailyTarget, "fake-codex");
  const dailyInvocationPath = resolve(dailyTarget, ".fixture-codex-invocations");
  const dailyResultPath = resolve(dailyTarget, ".fixture-daily-implementation.json");
  const dailyOutputRelative = ".agents/runs/daily-implementation.md";
  writeFileSync(
    dailyFakeCodex,
    `#!/bin/sh
while [ "$#" -gt 0 ]; do
  if [ "$1" = "--output-last-message" ]; then output="$2"; shift 2; continue; fi
  shift
done
if [ -n "$ASK_FAKE_INVOCATION_PATH" ]; then printf '%s\n' "invoked" >> "$ASK_FAKE_INVOCATION_PATH"; fi
if [ -z "$ASK_FAKE_RESULT_PATH" ]; then exit 3; fi
cp "$ASK_FAKE_RESULT_PATH" "$output"
`,
  );
  chmodSync(dailyFakeCodex, 0o755);
  writeFileSync(dailyResultPath, `${JSON.stringify(structuredResult(modeCases[0].response), null, 2)}\n`);
  const dailyExecution = runNode([
    dailyRunner,
    "--target", dailyTarget,
    "--prompt", "skill-implement.md",
    "--mode", "implementation",
    "--codex-bin", dailyFakeCodex,
    "--output", dailyOutputRelative,
    "--json",
  ], { cwd: dailyTarget, env: { ASK_FAKE_RESULT_PATH: dailyResultPath, ASK_FAKE_INVOCATION_PATH: dailyInvocationPath } });
  assertPass("daily installed runner fake Codex execution", dailyExecution);
  const dailyExecutionReport = JSON.parse(dailyExecution.stdout);
  assert.equal(dailyExecutionReport.status, "executed");
  assert.equal(dailyExecutionReport.execution_envelope_record?.persisted, true);
  assert.equal(existsSync(resolve(dailyTarget, dailyOutputRelative)), true);

  const dailyState = JSON.parse(readFileSync(resolve(dailyTarget, ".agent-spectrum-kernel/codex-install-state.json"), "utf8"));
  const knowledgeFixture = dailyState.skill_closure?.routing_fixtures?.find((fixture) => fixture.id === "explicit_knowledge_promotion");
  assert.equal(knowledgeFixture?.outcome, "capability_missing", "daily conditional knowledge route must remain unavailable");
  assert.equal(dailyState.selected_skills.includes("domain-rule-ledger"), false);
  const invocationsBeforeCapabilityStop = readFileSync(dailyInvocationPath, "utf8");
  const capabilityMissing = runNode([
    dailyRunner,
    "--target", dailyTarget,
    "--prompt", "skill-implement.md",
    "--mode", "implementation",
    "--required-gate", "domain-rule-ledger",
    "--codex-bin", dailyFakeCodex,
    "--output", ".agents/runs/daily-knowledge-promotion.md",
    "--json",
  ], { cwd: dailyTarget, env: { ASK_FAKE_RESULT_PATH: dailyResultPath, ASK_FAKE_INVOCATION_PATH: dailyInvocationPath } });
  assert.notEqual(capabilityMissing.status, 0, "daily unavailable conditional Skill must stop");
  const capabilityMissingReport = JSON.parse(capabilityMissing.stdout);
  assert.equal(capabilityMissingReport.status, "insufficient_evidence");
  assert.equal(capabilityMissingReport.execution_envelope_record?.envelope?.stop_reason?.status, "capability_missing");
  assert.equal(capabilityMissingReport.normalized_adapter_event?.stop?.status, "capability_missing");
  assert.equal(readFileSync(dailyInvocationPath, "utf8"), invocationsBeforeCapabilityStop, "capability_missing must stop before Codex invocation");

  const missingRecord = capabilityMissingReport.execution_envelope_record;
  assert.equal(missingRecord.emission_class, "inline_required");
  assert.match(missingRecord.envelope.next_action, /organizational.*setup plan.*setup check.*approval.*setup apply/u);
  const message = readFileSync(resolve(dailyTarget, capabilityMissingReport.output_path), "utf8");
  assert.equal(message.split("Execution Envelope:").length, 2);
  assert.match(message.split("Execution Envelope:")[0], /domain-rule-ledger.*independent work/su);
  assert.equal(capabilityMissingReport.execution_evidence.runtime_loaded_contracts.evidence_level, "none");
  assert.doesNotMatch(capabilityBlockedRiskReport.execution_envelope_record.envelope.next_action, /organizational|daily/u,
    "an arbitrary required gate has no known providing pack");

  const reviewArgs = [
    dailyRunner, "--target", dailyTarget, "--prompt", "skill-review.md", "--mode", "review",
    "--sandbox", "read-only", "--observed-signal", "architecture_decision", "--final-decision",
    "--codex-bin", dailyFakeCodex, "--output", ".agents/runs/daily-review.md",
  ];
  const reviewOptions = { cwd: dailyTarget, env: { ASK_FAKE_RESULT_PATH: dailyResultPath, ASK_FAKE_INVOCATION_PATH: dailyInvocationPath } };
  const unavailableReview = runNode([...reviewArgs, "--json"], reviewOptions);
  assert.notEqual(unavailableReview.status, 0);
  const reviewStop = JSON.parse(unavailableReview.stdout).execution_envelope_record;
  assert.equal(reviewStop.emission_class, "inline_required");
  assert.equal(reviewStop.envelope.stop_reason.status, "capability_missing");
  assert.ok(reviewStop.envelope.evidence_status.missing.includes("selected capability adr-review"));
  assert.match(reviewStop.envelope.next_action, /organizational.*approval/u);
  assert.equal(reviewStop.envelope.review_decision, undefined, "a preflight stop is not a review decision");
  const preview = runNode([...reviewArgs, "--dry-run"], reviewOptions);
  assert.notEqual(preview.status, 0);
  assert.match(preview.stdout, /adr-review.*setup plan.*approval/u);
  assert.equal(readFileSync(dailyInvocationPath, "utf8"), invocationsBeforeCapabilityStop);

  const selectedProjectionPath = resolve(dailyTarget, ".agents/skills/controlled-implementation/SKILL.md");
  const selectedProjectionContent = readFileSync(selectedProjectionPath, "utf8");
  rmSync(selectedProjectionPath);
  const missingSelectedSkill = runNode([dailyRunner, "--target", dailyTarget, "--prompt", "skill-implement.md", "--mode", "implementation", "--dry-run", "--json"], { cwd: dailyTarget });
  assert.notEqual(missingSelectedSkill.status, 0, "missing selected Skill projection must fail preflight");
  assert.match(missingSelectedSkill.stdout, /Codex discovery skill missing/u);
  writeFileSync(selectedProjectionPath, selectedProjectionContent);

  const selectedCanonicalPath = resolve(dailyTarget, "skills/controlled-implementation/SKILL.md");
  const selectedCanonicalContent = readFileSync(selectedCanonicalPath, "utf8");
  writeFileSync(selectedCanonicalPath, `${selectedCanonicalContent}\nlocal drift\n`);
  const driftedSelectedSkill = runNode([dailyRunner, "--target", dailyTarget, "--prompt", "skill-implement.md", "--mode", "implementation", "--dry-run", "--json"], { cwd: dailyTarget });
  assert.notEqual(driftedSelectedSkill.status, 0, "drifted selected canonical Skill must fail preflight");
  assert.match(driftedSelectedSkill.stdout, /compact-profile canonical source drift: skills\/controlled-implementation\/SKILL\.md/u);
  writeFileSync(selectedCanonicalPath, selectedCanonicalContent);

  const dailyStatePath = resolve(dailyTarget, ".agent-spectrum-kernel/codex-install-state.json");
  writeFileSync(dailyStatePath, `${JSON.stringify({
    ...dailyState,
    selected_skills: dailyState.selected_skills.filter((skill) => skill !== "controlled-implementation"),
  }, null, 2)}\n`);
  const mismatchedSelectedSkillInventory = runNode([dailyRunner, "--target", dailyTarget, "--prompt", "skill-implement.md", "--mode", "implementation", "--dry-run", "--json"], { cwd: dailyTarget });
  assert.notEqual(mismatchedSelectedSkillInventory.status, 0, "selected Skill state must remain bound to the projected inventory");
  assert.match(mismatchedSelectedSkillInventory.stdout, /compact-profile canonical source selected_skill_inventory_mismatch: selected_skills/u);
  writeFileSync(dailyStatePath, `${JSON.stringify(dailyState, null, 2)}\n`);

  const coordinatedState = JSON.parse(JSON.stringify(dailyState));
  coordinatedState.selected_skills = coordinatedState.selected_skills.filter((skill) => skill !== "controlled-implementation");
  coordinatedState.projection_plan.projected_managed_assets = coordinatedState.projection_plan.projected_managed_assets
    .filter((asset) => asset.path !== ".agents/skills/controlled-implementation/SKILL.md");
  const projection = coordinatedState.projection_plan;
  const coordinatedFingerprint = canonicalValueDigest({
    canonical_source_digest: projection.canonical_source_digest,
    renderer_id: projection.renderer_id,
    renderer_version: projection.renderer_version,
    renderer_profile: projection.renderer_profile,
    plan_shaping_options: projection.plan_shaping_options,
    renderer_inputs_digest: canonicalValueDigest(projection.renderer_inputs),
    managed_inventory_digest: canonicalValueDigest(projection.projected_managed_assets),
  });
  projection.fingerprint = coordinatedFingerprint;
  const dailyPromptPath = resolve(dailyTarget, ".agents/prompts/skill-implement.md");
  const dailyPromptContent = readFileSync(dailyPromptPath, "utf8");
  const coordinatedPromptContent = dailyPromptContent.replace(/^<!-- ASK_CODEX_COMPACT_PROFILE (\{[^\n]+\}) -->/u, (_line, metadata) => {
    const parsed = JSON.parse(metadata);
    parsed.p = coordinatedFingerprint.replace(/^sha256:/u, "");
    return `<!-- ASK_CODEX_COMPACT_PROFILE ${JSON.stringify(parsed)} -->`;
  });
  const promptRecord = coordinatedState.managed_files[".agents/prompts/skill-implement.md"];
  promptRecord.content = coordinatedPromptContent;
  promptRecord.sha256 = hashText(coordinatedPromptContent);
  promptRecord.compact_profile.profile_fingerprint = coordinatedFingerprint;
  promptRecord.compact_profile.rendered_sha256 = `sha256:${hashText(coordinatedPromptContent)}`;
  const selectedCompactProfile = coordinatedState.compact_runtime_profiles.find((profile) => profile.profile_id === promptRecord.compact_profile.profile_id);
  selectedCompactProfile.profile_fingerprint = coordinatedFingerprint;
  selectedCompactProfile.rendered_sha256 = promptRecord.compact_profile.rendered_sha256;
  writeFileSync(dailyPromptPath, coordinatedPromptContent);
  writeFileSync(dailyStatePath, `${JSON.stringify(coordinatedState, null, 2)}\n`);
  const missingMandatoryPromptContract = runNode([dailyRunner, "--target", dailyTarget, "--prompt", "skill-implement.md", "--mode", "implementation", "--dry-run", "--json"], { cwd: dailyTarget });
  assert.notEqual(missingMandatoryPromptContract.status, 0, "mandatory prompt contracts must remain selected and projected");
  assert.match(missingMandatoryPromptContract.stdout, /selected prompt contract required_skill_not_selected: controlled-implementation/u);
  writeFileSync(dailyPromptPath, dailyPromptContent);
  writeFileSync(dailyStatePath, `${JSON.stringify(dailyState, null, 2)}\n`);

  const withoutTrace = dailySkills.split(",").filter(id => id !== "traceability-visualization").join(",");
  assertPass("daily without traceability", runNode([codexInstaller, "--target", dailyTarget, "--profile", "daily", "--skills", withoutTrace]));
  mkdirSync(resolve(dailyTarget,".ask/models"),{recursive:true});
  writeFileSync(resolve(dailyTarget, ".ask/models/profile.json"), stageProfile);
  const noTrace = runNode([dailyRunner, "--target", dailyTarget, "--prompt", "skill-implement.md",
    "--codex-bin", dailyFakeCodex, "--json"], { cwd: dailyTarget, env: { ASK_FAKE_RESULT_PATH: dailyResultPath } });
  assertPass("unselected model support", noTrace);
  assert.equal(JSON.parse(noTrace.stdout).model_graph, undefined);
  assert.equal(existsSync(resolve(dailyTarget, ".ask/cache/model-graph.json")), false);

  console.log("Codex runner Execution Envelope conformance tests passed");
} finally {
  rmSync(fixtureRoot, { recursive: true, force: true });
}
