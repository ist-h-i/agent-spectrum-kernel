#!/usr/bin/env node
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import {
  canonicalJson,
  createAdoptionPlan,
  inspectRepository,
  recommendFromFacts,
  snapshotTarget,
  verifySavedPlan,
} from "./ask-setup.mjs";
import { auditFixtureTree, runSetupInputTests } from "./test-ask-setup-inputs.mjs";
import { runSetupGitTests, runSetupGitCliTests } from "./test-ask-setup-git.mjs";
import { runSetupApplyUnitTests } from "./test-ask-setup-apply.mjs";
import { runSetupApplyIntegrationTests } from "./test-ask-setup-apply-integration.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ASK_SETUP = resolve(REPO_ROOT, "scripts/ask-setup.mjs");
const HAS_FULL_SOURCE = existsSync(resolve(REPO_ROOT, "manifest.json"))
  && existsSync(resolve(REPO_ROOT, "scripts/install-kernel.mjs"))
  && existsSync(resolve(REPO_ROOT, "scripts/install-codex-adapter.mjs"));

function tempDir(prefix) {
  return realpathSync(mkdtempSync(resolve(tmpdir(), prefix)));
}

function runNode(script, args, { expected = [0], cwd = REPO_ROOT } = {}) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: "utf8",
    timeout: 180000,
    maxBuffer: 32 * 1024 * 1024,
  });
  if (!expected.includes(result.status)) {
    throw new Error(`${script} failed (${result.status}): ${(result.stderr || result.stdout || "").trim()}`);
  }
  return result;
}

function snapshotDigest(target) {
  return snapshotTarget(target).digest;
}

async function unitTests() {
  assert.equal(canonicalJson({ z: 1, a: { y: 2, x: 3 } }), '{"a":{"x":3,"y":2},"z":1}');

  const target = tempDir("ask-setup-unit-");
  try {
    writeFileSync(resolve(target, "AGENTS.md"), "project rules\n");
    const first = snapshotTarget(target);
    writeFileSync(resolve(target, "AGENTS.md"), "project rules changed\n");
    const second = snapshotTarget(target);
    assert.notEqual(first.digest, second.digest, "setup-relevant content changes must change the target snapshot");

    mkdirSync(resolve(target, "scripts"), { recursive: true });
    writeFileSync(resolve(target, "scripts/.env"), "SECRET=first\n");
    const secretFirst = snapshotTarget(target, { extraPaths: ["scripts"] });
    writeFileSync(resolve(target, "scripts/.env"), "SECRET=second\n");
    const secretSecond = snapshotTarget(target, { extraPaths: ["scripts"] });
    assert.equal(secretFirst.digest, secretSecond.digest, "secret content must be omitted from the setup snapshot");
  } finally {
    rmSync(target, { recursive: true, force: true });
  }

  const baseInspection = {
    snapshot: { entries: [] },
    ask: {
      active_adapters: [],
      codex: { selected_profile: null },
      claude: { selected_profile: null },
    },
    profiles: {
      codex: [{ profile: "implementation" }, { profile: "full" }],
      "claude-code": [{ profile: "daily" }, { profile: "organizational" }],
      "kernel-only": [{ profile: "kernel-only" }],
    },
  };
  for (const profile of [undefined, null, "kernel-only"]) {
    const recommendation = recommendFromFacts({ inspection: baseInspection, adapter: "kernel-only", profile });
    assert.equal(recommendation.profile, "kernel-only");
    assert.deepEqual(recommendation.human_decisions, []);
  }
  for (const profile of ["full", "not-a-profile", "", " "]) {
    assert.throws(() => recommendFromFacts({ inspection: baseInspection, adapter: "kernel-only", profile }), /Unknown kernel-only profile/);
  }

  const undecided = recommendFromFacts({ inspection: baseInspection });
  assert.equal(undecided.adapter, null);
  assert.ok(undecided.human_decisions.some((entry) => entry.id === "adapter"));

  const first = recommendFromFacts({ inspection: baseInspection, adapter: "claude-code" });
  assert.equal(first.profile, "daily");
  assert.deepEqual(first.human_decisions, []);
  const restricted = { inspection: baseInspection, adapter: "claude-code", requiredCapabilities: ["unknown-capability"] };
  assert.equal(recommendFromFacts(restricted).profile, null, "do not suggest a pack when required support is unknown");
  assert.equal(recommendFromFacts({ ...restricted, profile: "daily" }).profile, "daily", "keep explicit requests visible");
  const unavailableDaily = recommendFromFacts({ inspection: baseInspection, adapter: "codex" });
  assert.equal(unavailableDaily.profile, null);
  assert.deepEqual(unavailableDaily.human_decisions[0].options, ["implementation", "full"]);
  assert.equal(recommendFromFacts({ inspection: baseInspection, adapter: "claude-code", purpose: "organizational" }).profile, "organizational");
  assert.throws(() => recommendFromFacts({ inspection: baseInspection, adapter: "other" }), /Unknown adapter/);
  for (const path of ["install-state.json", "codex-install-state.json", "claude-install-state.json", "install-state.json.in-progress.json", "install-state.json/"]) {
    const inspection = structuredClone(baseInspection);
    inspection.snapshot.entries.push({ path: ".agent-spectrum-kernel/" + path });
    assert.equal(recommendFromFacts({ inspection, adapter: "claude-code" }).profile, null, path);
  }
  const existing = structuredClone(baseInspection);
  existing.ask.active_adapters = ["claude-code"];
  existing.ask.claude = { present: true, valid: true, selected_profile: "organizational", install_status: "installed" };
  existing.snapshot.entries.push({ path: ".agent-spectrum-kernel/claude-install-state.json" });
  assert.equal(recommendFromFacts({ inspection: existing }).profile, "organizational");
  for (const [adapter, state, profile] of [["claude-code", "claude", "daily"], ["codex", "codex", "implementation"]]) {
    const inspection = structuredClone(baseInspection);
    inspection.ask[state] = { present: true, valid: true, install_status: "installed", selected_profile: profile, selected_skills: ["ui-ux-design", "project-adoption-pack-generation"] };
    const current = inspection.profiles[adapter].find(p => p.profile === profile);
    current.selected_skills = ["ui-ux-design", "ask-ui-review", "ask-japanese-writing", "ask-ui-build"];
    const before = structuredClone(inspection);
    const retained = recommendFromFacts({ inspection, adapter });
    assert.deepEqual(retained.basis.profile_difference, {
      would_select: ["ask-japanese-writing", "ask-ui-build", "ask-ui-review"],
      would_deselect: ["project-adoption-pack-generation"],
    });
    assert.deepEqual(inspection, before, "a preview must preserve the current selection");
    assert.equal(recommendFromFacts({ inspection, adapter, profile }).basis.profile_difference, undefined);
    inspection.ask[state].selected_skills = [...current.selected_skills].reverse();
    assert.equal(recommendFromFacts({ inspection, adapter }).basis.profile_difference, undefined);
  }
  for (const state of [{ valid: false }, { install_status: "detached" }]) {
    const inspection = structuredClone(existing);
    Object.assign(inspection.ask.claude, state);
    assert.equal(recommendFromFacts({ inspection, adapter: "claude-code" }).profile, null);
  }

  const codex = recommendFromFacts({ inspection: baseInspection, adapter: "codex", purpose: "implementation" });
  assert.equal(codex.profile, "implementation");
  assert.equal(codex.basis.effectiveness_proven, false);

  const unavailable = recommendFromFacts({ inspection: baseInspection, adapter: "claude-code", purpose: "adoption" });
  assert.equal(unavailable.profile, null, "missing profile must not silently fall back to a broader profile");
  assert.ok(unavailable.human_decisions.some((entry) => entry.id === "profile_unavailable"));

  const highRiskFull = recommendFromFacts({ inspection: baseInspection, adapter: "codex", profile: "full", risk: "high" });
  assert.equal(highRiskFull.profile, null, "full must not be selected implicitly for high-risk work");
  assert.ok(highRiskFull.human_decisions.some((entry) => entry.id === "high_risk_full_profile"));
}

async function integrationTests() {
  if (!HAS_FULL_SOURCE) {
    console.log("SKIP integration: full ASK repository source is not available in this checkout");
    return;
  }

  runSetupGitCliTests({ setupScript: ASK_SETUP, repoRoot: REPO_ROOT, auditTree: auditFixtureTree });

  const target = tempDir("ask-setup-integration-");
  const outputRoot = tempDir("ask-setup-output-");
  try {
    writeFileSync(resolve(target, "AGENTS.md"), "# Project-owned instructions\n\nKeep this text.\n");
    writeFileSync(resolve(target, "README.md"), "# Sample target\n");
    mkdirSync(resolve(target, ".github/workflows"), { recursive: true });
    writeFileSync(resolve(target, ".github/workflows/ci.yml"), "name: fixture\n");
    const before = snapshotDigest(target);
    const fullBefore = auditFixtureTree(target);

    for (const adapter of ["codex", "claude-code"]) {
      const candidate = await createAdoptionPlan({ target, adapter });
      assert.deepEqual(candidate.selection, { adapter, profile: "daily" });
      assert.equal(candidate.readiness.installed, "planned_not_applied");
      assert.deepEqual(auditFixtureTree(target), fullBefore);
      assert.equal((await verifySavedPlan(candidate, { target })).valid, true);
    }
    await assert.rejects(() => createAdoptionPlan({ target, adapter: "codex", requiredCapabilities: ["not-a-runtime-capability"] }), /unsupported or unknown/);
    const unsupported = runNode(ASK_SETUP, ["recommend", "--target", target, "--adapter", "codex", "--require-capability", "lifecycle_hooks"]);
    assert.match(unsupported.stdout, /lifecycle_hooks.*unsupported/u);
    assert.doesNotMatch(unsupported.stdout, /daily/u);
    for (const suffix of [["--purpose"], ["--purpose", ""], ["--purpose", "--json"], ["--adapter"]]) {
      const result = runNode(ASK_SETUP, ["plan", "--target", target, "--adapter", "codex", ...suffix], { expected: [1] });
      assert.match(result.stderr, /requires an explicit/);
    }
    const first = await createAdoptionPlan({ target, adapter: "codex", profile: "minimal" });
    assert.equal(snapshotDigest(target), before, "plan generation must not change the target repository");
    assert.deepEqual(auditFixtureTree(target), fullBefore, "all target bytes must be unchanged, including paths outside the setup snapshot");
    assert.equal(first.selection.adapter, "codex");
    assert.equal(first.selection.profile, "minimal");
    assert.equal(first.portfolio.status, "unselected");
    assert.equal(first.readiness.installed, "planned_not_applied");
    assert.equal(first.readiness.activated, "insufficient_evidence");
    assert.equal(first.readiness.operational, "insufficient_evidence");
    assert.ok(first.operations.length > 0);
    assert.ok(first.verification.planning_phases.every((phase) => phase.exit_status === 0 && phase.dry_run_exit_status === 0));
    assert.ok(first.verification.planning_phases.every((phase) => /^sha256:[a-f0-9]{64}$/.test(phase.dry_run_output_digest)));
    assert.ok(first.preservation.project_owned_state.some((entry) => entry.path === "AGENTS.md"));
    const { validateJsonSchema } = await import("./json-schema-validation.mjs");
    const schemaErrors = validateJsonSchema(first, { schemaPath: resolve(REPO_ROOT, "schemas/adoption-plan.schema.json") });
    assert.deepEqual(schemaErrors, [], `adoption plan schema errors: ${schemaErrors.join(" | ")}`);

    const second = await createAdoptionPlan({ target, adapter: "codex", profile: "minimal" });
    assert.equal(second.plan_digest, first.plan_digest, "same source and target state must yield the same semantic plan digest");
    assert.equal(canonicalJson(second.operations), canonicalJson(first.operations));

    const planPath = resolve(outputRoot, "plan.json");
    const cliPlan = runNode(ASK_SETUP, ["plan", "--target", target, "--adapter", "codex", "--profile", "minimal", "--output", planPath, "--json"]);
    const saved = JSON.parse(readFileSync(planPath, "utf8"));
    const printed = JSON.parse(cliPlan.stdout);
    const otherCwd = resolve(outputRoot, "other-cwd");
    mkdirSync(otherCwd);
    const checkedFromElsewhere = runNode(ASK_SETUP, ["check", "--target", target, "--adapter", "codex", "--plan", planPath, "--json"], { cwd: otherCwd });
    assert.equal(JSON.parse(checkedFromElsewhere.stdout).valid, true, "cwd alone must not invalidate a saved plan");
    assert.equal(saved.plan_digest, printed.plan_digest);
    assert.deepEqual(await verifySavedPlan(saved, { target, adapter: "codex" }), {
      valid: true,
      plan_digest: saved.plan_digest,
      target_snapshot_digest: saved.target.snapshot_digest,
    });

    writeFileSync(resolve(target, "AGENTS.md"), "# Project-owned instructions\n\nChanged after plan.\n");
    await assert.rejects(() => verifySavedPlan(saved, { target, adapter: "codex" }), /changed after the plan|snapshot/i);
    writeFileSync(resolve(target, "AGENTS.md"), "# Project-owned instructions\n\nKeep this text.\n");
    await assert.rejects(() => verifySavedPlan(saved, { target, adapter: "claude-code" }), /adapter mismatch/i);

    const otherTarget = tempDir("ask-setup-other-");
    try {
      writeFileSync(resolve(otherTarget, "AGENTS.md"), "# Project-owned instructions\n\nKeep this text.\n");
      writeFileSync(resolve(otherTarget, "README.md"), "# Sample target\n");
      await assert.rejects(() => verifySavedPlan(saved, { target: otherTarget, adapter: "codex" }), /path does not match/i);
    } finally {
      rmSync(otherTarget, { recursive: true, force: true });
    }

    const insideOutput = resolve(target, "generated", "plan.json");
    const insideResult = runNode(ASK_SETUP, ["plan", "--target", target, "--adapter", "codex", "--profile", "minimal", "--output", insideOutput], { expected: [1] });
    assert.match(insideResult.stderr, /outside the target repository/i);
    assert.equal(existsSync(resolve(target, "generated")), false, "refused output must not create a target directory");

    const symlinkOutputRoot = tempDir("ask-setup-output-link-");
    try {
      const targetLink = resolve(symlinkOutputRoot, "target-link");
      try {
        symlinkSync(target, targetLink);
        const viaLink = resolve(targetLink, "created-by-output", "plan.json");
        const linkedResult = runNode(ASK_SETUP, ["plan", "--target", target, "--adapter", "codex", "--profile", "minimal", "--output", viaLink], { expected: [1] });
        assert.match(linkedResult.stderr, /outside the target repository/i);
        assert.equal(existsSync(resolve(target, "created-by-output")), false, "symlinked output ancestor must be rejected before mkdir");
      } catch (error) {
        if (error?.code !== "EPERM" && error?.code !== "EACCES") throw error;
      }
    } finally {
      rmSync(symlinkOutputRoot, { recursive: true, force: true });
    }

    writeFileSync(resolve(outputRoot, "existing.json"), "{}\n");
    const conflictOutput = runNode(ASK_SETUP, ["plan", "--target", target, "--adapter", "codex", "--profile", "minimal", "--output", resolve(outputRoot, "existing.json")], { expected: [1] });
    assert.match(conflictOutput.stderr, /already exists/i);

    const applyBefore = snapshotDigest(target);
    const apply = runNode(ASK_SETUP, ["apply", "--target", target], { expected: [1] });
    assert.match(apply.stderr, /apply requires --plan/i);
    assert.equal(snapshotDigest(target), applyBefore, "apply without an exact plan must fail before target mutation");

    await assert.rejects(() => createAdoptionPlan({ target, adapter: "codex", profile: "not-a-profile" }), /resolved profile|Outstanding decisions/i);
    await assert.rejects(() => createAdoptionPlan({ target, adapter: "codex", profile: "minimal", requiredCapabilities: ["not-a-capability"] }), /unsupported or unknown/i);

    const external = tempDir("ask-setup-external-");
    try {
      mkdirSync(resolve(target, ".agents/skills"), { recursive: true });
      writeFileSync(resolve(external, "SKILL.md"), "external\n");
      const selectedSkillPath = resolve(target, ".agents/skills/test-first-verification");
      try {
        symlinkSync(external, selectedSkillPath);
        await assert.rejects(() => createAdoptionPlan({ target, adapter: "codex", profile: "minimal" }), /Symlink is not supported/i);
      } catch (error) {
        if (error?.code !== "EPERM" && error?.code !== "EACCES") throw error;
      }
    } finally {
      rmSync(resolve(target, ".agents/skills/test-first-verification"), { recursive: true, force: true });
      rmSync(external, { recursive: true, force: true });
    }
  } finally {
    rmSync(target, { recursive: true, force: true });
    rmSync(outputRoot, { recursive: true, force: true });
  }

  for (const linkKind of ["absolute", "relative", "dangling", "chain"]) {
    const linked = tempDir("ask-setup-linked-target-");
    try {
      writeFileSync(resolve(linked, "local.md"), "project-owned rules\n");
      const link = linkKind === "absolute" ? resolve(linked, "local.md")
        : linkKind === "dangling" ? "missing.md" : linkKind === "chain" ? "middle" : "local.md";
      if (linkKind === "chain") symlinkSync("local.md", resolve(linked, "middle"));
      symlinkSync(link, resolve(linked, "AGENTS.md"));
      const before = auditFixtureTree(linked);
      const rejected = runNode(ASK_SETUP, ["plan", "--target", linked, "--adapter", "kernel-only", "--json"], { expected: [1] });
      assert.match(rejected.stderr, /Symlink is not supported/);
      assert.deepEqual(auditFixtureTree(linked), before, `${linkKind} symlink must not change any target bytes`);
    } finally {
      rmSync(linked, { recursive: true, force: true });
    }
  }

  const dirty = tempDir("ask-setup-dirty-");
  try {
    runNode(resolve(REPO_ROOT, "scripts/install-kernel.mjs"), ["--target", dirty, "--merge-agents", "--skills", "test-first-verification,handoff-generation,evidence-ledger,risk-gate"]);
    runNode(resolve(REPO_ROOT, "scripts/install-codex-adapter.mjs"), ["--target", dirty, "--profile", "minimal"]);
    const managed = resolve(dirty, ".agents/skills/test-first-verification/SKILL.md");
    writeFileSync(managed, `${readFileSync(managed, "utf8")}\nlocal dirty change\n`);
    const before = snapshotDigest(dirty);
    await assert.rejects(() => createAdoptionPlan({ target: dirty, adapter: "codex", profile: "minimal" }), /managed file conflict|modified locally/i);
    assert.equal(snapshotDigest(dirty), before, "conflict detection must not repair or overwrite the real target");
  } finally {
    rmSync(dirty, { recursive: true, force: true });
  }
}

async function sourceDriftIntegrationTests() {
  if (!HAS_FULL_SOURCE) return;
  const root = tempDir("ask-setup-source-drift-");
  try {
    const source = resolve(root, "source");
    // Never mutate the checkout running the suite or its recorded source revision.
    cpSync(REPO_ROOT, source, {
      recursive: true,
      filter: (path) => ![".git", "node_modules"].includes(path.split(/[\\/]/).at(-1)),
    });
    const script = resolve(source, "scripts/ask-setup.mjs");
    for (const [adapter, profile] of [["kernel-only", "kernel-only"], ["codex", "minimal"], ["claude-code", "implementation"]]) {
      const target = resolve(root, `target-${adapter}`);
      mkdirSync(target);
      writeFileSync(resolve(target, "AGENTS.md"), "# Local rules\n");
      const before = auditFixtureTree(target);
      const planPath = resolve(root, `${adapter}-plan.json`);
      const result = runNode(script, ["plan", "--target", target, "--adapter", adapter, "--profile", profile, "--output", planPath, "--json"]);
      const plan = JSON.parse(result.stdout);
      const checkArgs = ["check", "--target", target, "--adapter", adapter, "--plan", planPath, "--json"];
      assert.equal(JSON.parse(runNode(script, checkArgs).stdout).valid, true);
      const paths = ["AGENTS.md", "CUSTOM_INSTRUCTIONS.md", "skills/test-first-verification/SKILL.md", "docs/execution-envelope-contract.md"];
      if (adapter !== "kernel-only") paths.push("scripts/fixed-entry-profile.mjs", "scripts/asset-registry.mjs");
      for (const path of paths) {
        assert.ok(plan.source.files.some((file) => file.path === path), `${path} must be bound for ${adapter}`);
        const file = resolve(source, path);
        const original = readFileSync(file);
        try {
          writeFileSync(file, Buffer.concat([original, Buffer.from("\n")]));
          const rejected = runNode(script, checkArgs, { expected: [1] });
          assert.match(rejected.stderr, /source changed after the plan/);
        } finally {
          writeFileSync(file, original);
        }
        assert.equal(JSON.parse(runNode(script, checkArgs).stdout).valid, true, "restored source must validate again");
      }
      assert.deepEqual(auditFixtureTree(target), before, `${adapter} plan/check must leave every target byte unchanged`);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

runSetupInputTests();
runSetupGitTests();
await unitTests();
await runSetupApplyUnitTests();
await integrationTests();
await sourceDriftIntegrationTests();
if (HAS_FULL_SOURCE) await runSetupApplyIntegrationTests();
console.log("ASK setup tests passed");
