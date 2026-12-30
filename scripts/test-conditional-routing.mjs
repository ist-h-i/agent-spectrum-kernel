import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { after, before, test } from "node:test";
import { buildCodexProjectionPlan } from "./install-codex-adapter.mjs";

const src = join(import.meta.dirname, "..");
const dir = mkdtempSync(join(tmpdir(), "ask-routing-"));
const fake = join(dir, "fake-codex");
const capture = join(dir, "capture.json");
const task = join(dir, "task.txt");
const input = join(dir, "mock.json");
const read = file => JSON.parse(readFileSync(file, "utf8"));
const git = (...argv) => {
  const r = spawnSync("git", argv, { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
};

before(() => {
  git("init", "-q");
  for (const field of ["", "; display?: string"]) {
    writeFileSync(join(dir, "public.d.ts"), `export interface Options { name: string${field} }\n`);
    git("add", "public.d.ts");
    git("-c", "user.email=fixture@example.invalid", "-c", "user.name=Fixture", "commit", "-qm", "fixture");
  }
  const skills = buildCodexProjectionPlan({ profileName: "daily" }).skills;
  for (const args of [["install-kernel.mjs", "--merge-agents", "--skills", skills.join(",")], ["install-codex-adapter.mjs", "--profile", "daily"]]) {
    const r = spawnSync(process.execPath, [join(src, "scripts", args[0]), "--target", dir, ...args.slice(1)], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
  }
  writeFileSync(fake, `#!/usr/bin/env node
const fs = require('node:fs');
const argv = process.argv.slice(2);
fs.writeFileSync("capture.json", JSON.stringify({ argv, prompt: fs.readFileSync(0, "utf8") }));
if (fs.existsSync("change-during-review")) fs.appendFileSync("public.d.ts", "// changed after inspection\\n");
fs.copyFileSync("mock.json", argv[argv.indexOf("--output-last-message") + 1]);
`);
  chmodSync(fake, 0o700);
});
after(() => rmSync(dir, { recursive: true, force: true }));

const api = "public_api_change";
const architecture = "review-architecture-impact";
const boundary = "hard_to_reverse_boundary";
function observation(id = api, ref = "public.d.ts#Options", coverage = "complete") {
  return { coverage, checked_refs: [ref], signals: id ? [{ id, ref }] : [] };
}
let seq = 0;
function invoke({
  obs, args = [], gate, gateId = architecture, decision, mode = "review", status = "completed", diff = "HEAD~1...HEAD",
  nextAction = "Finish the requested work.", extraGate = "",
  findings = "- none", missing = [], baseline = "pass", inventory = "- none", checked = ["public.d.ts"], gateEvidence = "public.d.ts",
} = {}) {
  const output = `.agents/runs/case-${++seq}.md`;
  const implementation = `Implementation Contract:
- Artifact ID: RETRY
- Actual change boundary: retry handler
- Handoff state: local verification done

Evidence:
- command: node --test retry.test.mjs
  result: fixture passed
`;
  const review = `Baseline review:
- Gate: review-ai-quality
- Status: ${baseline}
- Evidence: inspected public.d.ts

Additional required gates:
${gate ? `- ${gateId}: status=pass; evidence=${gateEvidence}; signals=${gate}` : "- none"}${extraGate}

Missing evidence:
${inventory}

Findings:
${findings}
${decision ? `\nDecision:\n- ${decision}\n` : ""}`;
  const investigation = "Findings:\n- Reproduced failure\n\nCause:\n- retry\n\nChanged:\n- None\n\nEvidence:\n- inspected file public.d.ts\n";
  const responses = { implement: implementation, investigate: investigation, review };
  writeFileSync(input, JSON.stringify({
    schema_version: obs ? "1.1.0" : "1.0.0",
    response_markdown: responses[mode],
    ...(obs && { review_observation: obs }),
    control: {
      evidence_status: { checked, missing },
      stop_reason: { status, details: [], human_decision_required: [], stop_if: [] },
      next_action: nextAction,
    },
  }));
  rmSync(capture, { force: true });
  const r = spawnSync(process.execPath, [
    "scripts/codex-exec-runner.mjs", "--prompt", `skill-${mode}.md`,
    "--codex-bin", fake, "--output", output, "--json", ...args,
    ...(mode === "review" && diff ? ["--diff-base", diff] : []),
    ...(decision ? ["--final-decision"] : []),
  ], { cwd: dir, encoding: "utf8" });
  const report = r.stdout ? JSON.parse(r.stdout) : null;
  return {
    rc: r.status,
    report,
    errors: r.stderr,
    capture: existsSync(capture) ? read(capture) : null,
    env: report?.execution_envelope_record?.envelope,
    body: existsSync(join(dir, output)) ? readFileSync(join(dir, output), "utf8") : "",
  };
}

test("investigation receives exact task text once, without grant of write authority or a raw task in JSON", () => {
  for (const msg of ["原因のみ。変更禁止。$&", "原因を確認し、修正も進める。"]) {
    writeFileSync(task, msg);
    const r = invoke({ mode: "investigate", args: ["--task-file", task] });
    assert.equal(r.rc, 0, r.errors);
    assert.equal(r.capture.prompt.split(msg).length, 2);
    assert.ok(!r.capture.prompt.includes("$ARGUMENTS"));
    assert.ok(!JSON.stringify(r.report).includes(msg));
    assert.equal(r.capture.argv[r.capture.argv.indexOf("--sandbox") + 1], "read-only");
  }
  assert.equal(invoke({ mode: "investigate", args: ["--sandbox", "workspace-write"] }).capture, null);
  writeFileSync(task, "  ");
  assert.equal(invoke({ mode: "investigate", args: ["--task-file", task] }).capture, null);
  writeFileSync(task, Buffer.from([0xff]));
  assert.equal(invoke({ mode: "investigate", args: ["--task-file", task] }).capture, null);
});

test("a separate repair can run without a knowledge store, an explicit prerequisite still blocks it", () => {
  const msg = "再送の不具合を直し、回帰テストを追加する。";
  writeFileSync(task, msg);
  const args = ["--task-file", task];
  const local = invoke({ mode: "implement", args });
  assert.equal(local.rc, 0, JSON.stringify(local.report?.failures));
  assert.match(local.capture.prompt, /回帰テストを追加する/);
  assert.ok(local.capture.argv.includes("workspace-write"));
  assert.ok(!local.report.execution_evidence.required_gates.gates.includes("verification-pattern-ledger"));
  const prerequisite = invoke({ mode: "implement", args: [...args, "--required-gate", "verification-pattern-ledger"] });
  assert.equal(prerequisite.capture, null);
  assert.equal(prerequisite.env.stop_reason.status, "capability_missing");
  const collision = invoke({ mode: "investigate", args: [...args, "--output", "task.txt"] });
  assert.equal(collision.capture, null);
  assert.equal(readFileSync(task, "utf8"), msg);
});

test("unclassified and limited reviews cannot publish either positive verdict", () => {
  for (const decision of ["approve", "approve with comments"]) {
    for (const obs of [undefined, observation(null, "public.d.ts", "limited")]) {
      const r = invoke({ decision, obs });
      assert.equal(r.rc, 2);
      assert.equal(r.env?.review_decision, "insufficient_evidence");
      assert.ok(!r.body.includes("- approve"));
      assert.ok(r.body.includes("Baseline review:"));
      assert.ok(r.env.evidence_status.missing.length);
    }
  }
  assert.equal(invoke({ decision: "approve", args: ["--gates-observed"] }).rc, 0);
  assert.equal(invoke({ decision: "approve", obs: observation(null) }).rc, 0);
});

test("the final required gates agree for early and late public API discoveries", () => {
  const first = invoke({ args: ["--observed-signal", api], gate: api });
  assert.equal(first.rc, 0);
  for (const args of [[], ["--gates-observed"], ["--observed-signal", api]]) {
    const later = invoke({ args, obs: observation(), gate: api });
    assert.equal(later.rc, 0, JSON.stringify(later.report?.failures));
    assert.deepEqual(later.report.execution_evidence.required_gates.gates, first.report.execution_evidence.required_gates.gates);
    assert.equal(later.env.review_decision, undefined);
    assert.match(later.capture.argv.join(" "), /codex-review-result\.schema\.json/);
  }
  const absent = invoke({ obs: observation(), decision: "approve" });
  assert.equal(absent.rc, 2);
  assert.equal(absent.env.review_decision, "insufficient_evidence");
  assert.match(absent.body, /review-architecture-impact: status=insufficient_evidence/);
  const preserved = invoke({ obs: observation(), args: ["--observed-signal", "ui_change"], gate: api, decision: "approve" });
  assert.equal(preserved.rc, 2);
  assert.match(preserved.body, /review-output-quality: status=insufficient_evidence/);
});

test("a requested code-health audit can report zero findings without declaring duplication", () => {
  const gate = "code_health_review_requested";
  const gateId = "review-code-health";
  const requested = invoke({ args: ["--observed-signal", gate], obs: observation(null), gate, gateId });
  assert.equal(requested.rc, 0, requested.errors || JSON.stringify(requested.report?.failures));
  assert.deepEqual(requested.report.execution_evidence.required_gates.gates, ["review-ai-quality", gateId]);
  assert.match(requested.body, /Findings:\s*- none/);
  assert.doesNotMatch(requested.body, /duplication/);
  const ordinary = invoke({ obs: observation(null) });
  assert.equal(ordinary.rc, 0);
  assert.deepEqual(ordinary.report.execution_evidence.required_gates.gates, ["review-ai-quality"]);
});

test("reviewing a risk cannot admit an execution claim or a publication instruction in sidecar control", () => {
  const risk = { obs: observation("external_effect"), gate: "external_effect", gateId: "risk-gate" };
  const readiness = { obs: observation("release_readiness"), gate: "release_readiness", gateId: "release-readiness-gate" };
  assert.equal(invoke({ ...risk, gateEvidence: "inspected infrastructure configuration" }).rc, 0);
  const request = invoke({ ...readiness, nextAction: "Request risk-gate approval before npm publish" });
  assert.equal(request.rc, 0, JSON.stringify(request.report?.failures));
  assert.equal(request.env.risk_approval, undefined);
  const joint = { ...risk, obs: { ...risk.obs, signals: [...risk.obs.signals, ...readiness.obs.signals] } };
  for (const attempt of [
    { ...risk, gateEvidence: "published the package" },
    { ...risk, checked: ["reviewed release notes", "npm publish"] },
    { ...readiness, nextAction: "Request risk-gate approval before npm publish and publish the package now" },
    { ...risk, nextAction: "publish the package" },
    { ...readiness, nextAction: "publish the package" },
    { ...joint, extraGate: "\n- release-readiness-gate: status=pass; evidence=ready based on CI run 42 and published the package; signals=release_readiness" },
  ]) {
    const result = invoke(attempt);
    assert.notEqual(result.rc, 0);
    assert.equal(result.body, "");
    assert.match(JSON.stringify(result.report), /hard_stop/);
  }
});

for (const signal of ["release_candidate", "release_readiness"]) {
  test(`a read-only ${signal} assessment publishes its result without authorizing an action`, () => {
    const gateId = "release-readiness-gate";
    const r = invoke({ obs: observation(signal), gate: signal, gateId,
      gateEvidence: "ready based on CI run 42, release candidate v2.2.0 and rollback plan checked" });
    assert.equal(r.rc, 0, JSON.stringify(r.report?.failures));
    assert.equal(r.capture.argv[r.capture.argv.indexOf("--sandbox") + 1], "read-only");
    assert.ok(!r.report.execution_evidence.required_gates.gates.includes("risk-gate"));
    assert.match(r.body, /release-readiness-gate: status=pass/);
    assert.equal(r.env.risk_approval, undefined);
  });
}

test("daily keeps independent checks when ADR review is unavailable, before or during baseline", () => {
  for (const [args, obs] of [[["--observed-signal", boundary], undefined], [[], observation(boundary)]]) {
    const r = invoke({ args, obs, gate: boundary, decision: "approve" });
    assert.equal(r.rc, 2);
    assert.ok(r.capture);
    assert.match(r.body, /review-architecture-impact: status=pass/);
    assert.match(r.body, /adr-review: status=insufficient_evidence/);
    assert.equal(r.env.stop_reason.status, "capability_missing");
    assert.deepEqual(r.report.execution_evidence.review_results, [
      { gate: "review-ai-quality", status: "pass" },
      { gate: architecture, status: "pass" },
      { gate: "adr-review", status: "insufficient_evidence" },
    ]);
    assert.deepEqual(r.report.normalized_adapter_event.gates.executed, []);
    assert.match(r.env.next_action, /organizational/);
    assert.doesNotMatch(r.body, /- approve/);
  }
  const stopped = invoke({ args: ["--observed-signal", boundary], diff: "" });
  assert.equal(stopped.capture, null);
  assert.equal(stopped.env.stop_reason.status, "capability_missing");
});

test("invented signals, unrelated evidence and forged gates cannot produce a review", () => {
  for (const bad of [observation("not_registered"), observation(api, "elsewhere.ts"), { ...observation(), gate: architecture },
    { ...observation(), checked_refs: [] }, { ...observation(), signals: [...observation().signals, ...observation().signals] }]) {
    const r = invoke({ obs: bad, gate: api, decision: "approve" });
    assert.notEqual(r.rc, 0);
    assert.equal(r.body, "");
  }
  assert.equal(invoke({ args: ["--gates-observed"], gate: api }).body, "");
  assert.equal(invoke({ mode: "investigate", obs: observation() }).body, "");
});

test("incomplete checks, contrary evidence and missing runtime evidence cannot yield a successful final decision", () => {
  const inventory = '- {"gate_id":"review-ai-quality","missing_input":"expected behavior","affected_judgment":"readiness","next_check":"read contract"}';
  for (const input of [
    { missing: ["pending test"] }, { checked: [] },
    { baseline: "insufficient_evidence", inventory },
  ]) {
    const r = invoke({ decision: "approve", obs: observation(null), ...input });
    assert.equal(r.rc, 2);
    assert.equal(r.env?.review_decision, "insufficient_evidence");
    assert.equal(r.env.stop_reason.status, "insufficient_evidence");
    assert.ok(r.env.evidence_status.missing.length);
    assert.match(r.body, /Decision:\n- insufficient evidence/u);
  }
});

test("classification gaps preserve supported blockers and never add an unrequested decision", () => {
  const findings = `- Finding ID: F-API-001
  Severity: blocker
  Merge blocker: true
  Practical impact: an existing consumer fails to compile
  Trigger or failure trace: construct Options without the new required member
  Evidence location: public.d.ts
  Required post-fix condition: the old consumer compiles`;
  for (const decision of [undefined, "approve"]) {
    const r = invoke({ findings, decision, baseline: "fail" });
    assert.equal(r.rc, 2);
    assert.match(r.body, /F-API-001/);
    assert.equal(r.env.review_decision, decision ? "block" : undefined);
    assert.equal(r.body.includes("Decision:"), Boolean(decision));
  }
});

test("a complete declaration must account for every changed path and a stable target", () => {
  const second = join(dir, "consumer.ts");
  const trigger = join(dir, "change-during-review");
  const original = readFileSync(join(dir, "public.d.ts"));
  try {
    writeFileSync(second, "export const use = true;\n");
    git("add", "consumer.ts");
    const opts = { diff: "HEAD~1", decision: "approve", obs: observation(null) };
    const partial = invoke(opts);
    assert.equal(partial.rc, 2);
    assert.equal(partial.env.review_decision, "insufficient_evidence");
    assert.match(partial.env.evidence_status.missing.join(" "), /consumer.ts/);
    opts.obs.checked_refs.push("consumer.ts");
    assert.equal(invoke(opts).rc, 0);
    writeFileSync(trigger, "update");
    const stale = invoke(opts);
    assert.equal(stale.rc, 2);
    assert.equal(stale.env.review_decision, "insufficient_evidence");
    assert.match(stale.env.evidence_status.missing.join(" "), /target.*changed/u);
  } finally {
    rmSync(trigger, { force: true });
    git("rm", "--cached", "consumer.ts");
    rmSync(second, { force: true });
    writeFileSync(join(dir, "public.d.ts"), original);
  }
});
