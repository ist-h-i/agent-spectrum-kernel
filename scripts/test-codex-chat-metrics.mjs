#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { validateJsonSchema } from "./json-schema-validation.mjs";
import { recordMetricsEvent } from "./ai-metrics-record.mjs";
import { aggregateCodexMetrics, CODEX_METRICS_STORE, inspectCodexMetrics } from "./codex-metrics-collector.mjs";
import { resolveObservabilityPath } from "./observability-paths.mjs";

const scripts = dirname(fileURLToPath(import.meta.url));
const reportErrors = report => validateJsonSchema(report, { schemaPath: resolve(scripts, "../schemas/adoption-report.schema.json") });
const root = mkdtempSync(resolve(tmpdir(), "codex chat fixture-"));
const cwd = resolve(root, "nested");
const config = resolve(root, ".ask/local/codex-metrics.json");
const store = resolveObservabilityPath(root, CODEX_METRICS_STORE);
const health = resolveObservabilityPath(root, "ask-runtime/metrics/codex-health.json");
const collector = resolve(root, "scripts/codex-metrics-collector.mjs");
const secret = "sk-private-synthetic-marker";
const stop = { hook_event_name: "Stop", cwd, session_id: "raw-session", turn_id: "raw-turn",
  last_assistant_message: secret, transcript_path: resolve(root, secret), stop_hook_active: false };
const tool = (id, command, tool_name = "Bash") => ({ ...stop, hook_event_name: "PostToolUse", tool_name,
  tool_use_id: `raw-tool-${id}`, tool_input: { command, description: secret }, tool_response: { output: secret, exit_code: 1 } });

before(() => {
  for (const installer of ["install-kernel.mjs", "install-codex-adapter.mjs"]) {
    const result = spawnSync(process.execPath, [resolve(scripts, installer), "--target", root], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
  }
  mkdirSync(cwd);
  mkdirSync(dirname(config), { recursive: true });
});
beforeEach(() => {
  rmSync(dirname(store), { recursive: true, force: true });
  writeFileSync(config, JSON.stringify({ schema_version: "1.0.0", enabled: true }));
});
after(() => rmSync(root, { recursive: true, force: true }));

function hook(event, managed = false) {
  const result = spawnSync(process.execPath, [collector, "chat-hook"], {
    cwd, encoding: "utf8", env: { ...process.env, ASK_CODEX_MANAGED_RUN: managed ? "1" : "" },
    input: typeof event === "string" ? event : JSON.stringify(event),
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.equal(result.stdout.trim(), "{}");
}

// @trace {"kind":"specification","artifact_id":"codex__metrics--specification","item_id":"metrics","observed_revision":1,"check_kind":"integration"}
test("installed hook groups tool attempts and Stop by turn, with only controlled activity and no success claim", () => {
  hook(tool(1, `npm test -- ${secret}`));
  hook(tool(2, secret, "apply_patch"));
  hook(tool(3, "cat ../.agents/skills/test-first-verification/SKILL.md"));
  hook(tool(4, `cat ../.agents/skills/${secret}/SKILL.md`));
  hook(tool(5, `echo 'npm test' ${secret}`));
  hook({ ...stop, prompt: secret, task_id: secret, task_type: "review", skills_used: [secret], outcome_metrics: { task_completed: true } });
  const inspected = inspectCodexMetrics(root);
  assert.equal(inspected.invalid_lines, 0);
  assert.equal(inspected.events.length, 6);
  assert.equal(new Set(inspected.events.map(item => item.event.task_id)).size, 1);
  for (const { event } of inspected.events) {
    assert.match(event.task_id, /^task:codex-chat:sha256:[a-f0-9]{64}$/);
    assert.ok(event.evidence_references.includes("collector:codex-chat-metrics:1.0.0"));
    assert.deepEqual(event.skills_used, []);
    assert.equal(event.task_type, "other");
    assert.deepEqual(event.outcome_metrics, {});
  }
  const result = aggregateCodexMetrics(root);
  assert.equal(result.report.summary.tasks_reviewed, 1);
  assert.equal(result.report.summary.event_count, 6);
  assert.equal(result.report.summary.completed_tasks, null);
  assert.equal(result.report.summary.insufficient_evidence, null);
  assert.equal(result.report.skill_usage.missing_evidence_count, null);
  assert.ok(result.report.observation_gaps.includes("insufficient_evidence"));
  assert.equal(result.runner_activity, undefined);
  assert.deepEqual(reportErrors(result.report), []);
  assert.ok(reportErrors({ ...result.report, observation_gaps: ["unexpected"] }).length);
  assert.ok(reportErrors({ ...result.report, summary: { ...result.report.summary, tasks_reviewed: null } }).length);
  assert.ok(reportErrors({ ...result.report, summary: { ...result.report.summary, completed_tasks: -1 } }).length);
  assert.equal(result.report.summary.validation_failed, null);
  assert.equal(result.report.summary.verification_commands, null);
  assert.deepEqual(result.chat_activity, { turns: 1, stops: 1, bash_calls: 4, patch_calls: 1,
    command_attempts: 3, verification_commands: 1, verification_by_kind: { test: 1 },
    skill_read_attempts: { "test-first-verification": 1 } });
  const output = readFileSync(store, "utf8") + JSON.stringify(result);
  for (const value of [secret, "raw-tool", "raw-session", "raw-turn", "npm test", "SKILL.md", root]) {
    assert.ok(!output.includes(value), value);
  }
});

test("a Stop alone records a turn, replay preserves the first observation, distinct turns and sessions stay separate", () => {
  hook(stop);
  const original = readFileSync(store, "utf8");
  hook({ ...stop, stop_hook_active: true });
  assert.equal(readFileSync(store, "utf8"), original);
  hook({ ...stop, turn_id: "second" });
  hook({ ...stop, session_id: "other" });
  hook({ ...tool(1, "node --test"), session_id: "other" });
  hook(tool(1, "node --test"));
  assert.equal(aggregateCodexMetrics(root).report.summary.tasks_reviewed, 3);
  assert.equal(aggregateCodexMetrics(root).chat_activity.stops, 3);
  assert.equal(aggregateCodexMetrics(root).chat_activity.verification_commands, 2);
  const outside = aggregateCodexMetrics(root, { periodEnd: "2000-01-01" });
  assert.equal(outside.evidence.length, 0);
  assert.equal(outside.chat_activity, undefined);
});

test("concurrent duplicate delivery counts each tool once and separates verification kinds", async () => {
  const run = promisify(execFile);
  const commands = ["npm run lint", "npx tsc --noEmit", "pnpm build", "node scripts/validate-repo.mjs", "pytest -q"];
  await Promise.all([...commands, ...commands].map(async (command, index) => {
    const child = run(process.execPath, [collector, "chat-hook"], { cwd, env: { ...process.env, ASK_CODEX_MANAGED_RUN: "" } });
    child.child.stdin.end(JSON.stringify(tool(index % commands.length, command)));
    const { stdout, stderr } = await child;
    assert.equal(stdout.trim(), "{}");
    assert.equal(stderr, "");
  }));
  const result = aggregateCodexMetrics(root);
  assert.equal(result.report.summary.event_count, 5);
  assert.equal(result.chat_activity.turns, 1);
  assert.equal(result.chat_activity.stops, 0);
  assert.deepEqual(result.chat_activity.verification_by_kind, { test: 1, lint: 1, build: 1, typecheck: 1, validate: 1 });
});

test("missing, disabled and invalid opt-in and managed Codex child never record a chat task", () => {
  hook(stop, true);
  hook(tool(1, "npm test"), true);
  hook({ ...stop, last_assistant_message: "x".repeat(1024 * 1024) }, true);
  rmSync(config);
  hook(stop);
  assert.equal(existsSync(health), false);
  for (const value of [{ enabled: false }, { enabled: "true" }, { enabled: true, extra: secret }]) {
    writeFileSync(config, JSON.stringify({ schema_version: "1.0.0", ...value }));
    hook(stop);
  }
  assert.equal(existsSync(store), false);
});

test("malformed, oversized, out-of-scope and unidentifiable events cannot produce a chat task", () => {
  for (const input of [`{${secret}`, null, { ...stop, session_id: "" }, { ...stop, turn_id: null },
    { ...stop, cwd: dirname(root) }, { ...stop, hook_event_name: "SubagentStop" }, { ...stop, agent_id: secret },
    { ...tool(1, "npm test"), tool_use_id: " " }, tool(1, secret, "mcp__custom"), tool(1, { secret }),
    { ...stop, last_assistant_message: "x".repeat(1024 * 1024) }]) hook(input);
  assert.equal(existsSync(store), false);
  assert.ok(!readFileSync(health, "utf8").includes(secret));
});

test("persistence errors never affect the chat response or leak raw diagnostics", () => {
  mkdirSync(store, { recursive: true });
  hook(stop);
  const diagnostic = readFileSync(health, "utf8");
  assert.equal(JSON.parse(diagnostic).reason, "persistence_failed");
  assert.ok(!diagnostic.includes(secret));
});

test("shared recorder keeps default updates and runner-only output while mixed chat counts remain scoped", () => {
  hook(stop);
  const event = inspectCodexMetrics(root).events[0].event;
  const runner = { ...event, event_id: "fixture-runner", task_id: "fixture-task",
    verification_metrics: { insufficient_evidence_reported: true },
    evidence_references: ["adapter:codex", "collector:codex-runner-metrics:1.0.0"], occurred_at: "2000-01-01T00:00:00.000Z" };
  assert.equal(recordMetricsEvent(store, runner), "recorded");
  assert.equal(recordMetricsEvent(store, { ...runner, task_type: "implementation" }), "updated");
  const onlyRunner = aggregateCodexMetrics(root, { periodEnd: "2000-01-01" });
  assert.deepEqual(reportErrors(onlyRunner.report), []);
  assert.equal(onlyRunner.chat_activity, undefined);
  assert.equal(onlyRunner.report.summary.insufficient_evidence, 1);
  const result = aggregateCodexMetrics(root);
  assert.equal(result.report.summary.tasks_reviewed, 2);
  assert.equal(result.report.summary.insufficient_evidence, null);
  assert.equal(result.report.skill_usage.missing_evidence_count, null);
  assert.ok(result.unknown.includes("insufficient_evidence"));
  assert.deepEqual(reportErrors(result.report), []);
  assert.deepEqual(result.runner_activity, { runs: 1, insufficient_evidence: 1 });
  assert.equal(result.chat_activity.turns, 1);
  assert.equal(result.report.summary.command_attempts, null);
});
