import "./test-japanese-writing.mjs";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, resolve, relative as relativePath } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { startTextCheck } from "../skills/ask-ui-build/references/text-check.mjs";
import { buildClaudeProjectionPlan, normalizeClaudeManagedHooks, setupProjection as claudeUpdate } from "./install-claude-adapter.mjs";
import { buildCodexProjectionPlan, setupProjection as codexUpdate } from "./install-codex-adapter.mjs";
import { inspectCodexDiscoverySkillAssets, inspectCodexProjectionCanonicalInputs } from "./ask-shared.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const refs = ["principles.md", "decision-patterns.md", "anti-patterns.md", "ui-capability-contract.md", "visual-direction.md", "working-state.md"];
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const definitions = [
  { adapter: "claude", surface: ".claude", plan: buildClaudeProjectionPlan, update: claudeUpdate },
  { adapter: "codex", surface: ".agents", plan: buildCodexProjectionPlan, update: codexUpdate },
];
const additions = ["ask-ui-build", "ask-ui-review", "ask-japanese-writing"];
const claudeRule = ".claude/rules/ask-reader-output.md";
const selection = (plan) => plan.selectedSkills ?? plan.skills;
const personalSkillHint = /\.codex\/skills\/|(?:^|[^\w-])(?:ui-design|ui-contract|ui-build|ui-review|japanese-expression)(?![\w-])/u;

test("reader-facing entry points do not name personal skills", () => {
  for (const path of ["AGENTS.md", "CUSTOM_INSTRUCTIONS.md", "skills/skill-router/SKILL.md", `adapters/claude-code/project/${claudeRule}`]) {
    assert.doesNotMatch(readFileSync(resolve(root, path), "utf8"), personalSkillHint, path);
  }
});

function linkedReferences(entry) {
  return [...entry.matchAll(/\]\((references\/[^)#]+)(?:#[^)]*)?\)/gu)].map(match => match[1]);
}

test("selected interface and writing skills link directly to their own guides", () => {
  for (const [skill, guide] of [
    ["ui-ux-design", "visual-direction.md"],
    ["ask-ui-build", "graphics-and-playback.md"],
    ["ui-ux-design", "ui-capability-contract.md"],
    ["ask-ui-build", "rendered-checks.md"],
    ["ask-ui-build", "text-check.mjs"],
    ["ask-ui-review", "review-questions.md"],
    ["ask-japanese-writing", "grammar-and-semantics.md"],
    ["ask-japanese-writing", "typography.md"],
  ]) {
    const entry = readFileSync(resolve(root, "skills", skill, "SKILL.md"), "utf8");
    const links = linkedReferences(entry);
    assert.ok(links.includes(`references/${guide}`), `${skill} cannot reach ${guide}`);
  }
});

function installerFixture(t) {
  const target = realpathSync(mkdtempSync(resolve(tmpdir(), "ask-reader-")));
  t.after(() => rmSync(target, { recursive: true, force: true }));
  const attempt = (script, ...args) => spawnSync(process.execPath, [resolve(root, "scripts", script), "--target", target, ...args],
    { encoding: "utf8", timeout: 120000 });
  const run = (script, ...args) => {
    const result = attempt(script, ...args);
    assert.equal(result.status, 0, result.stderr);
  };
  return { target, run, attempt };
}

test("recognized legacy Claude commands migrate without claiming a same-name local script", () => {
  const legacy = "node ${CLAUDE_PROJECT_DIR}/scripts/ai-metrics-record.mjs --hook-event Stop --event-kind task_stop";
  const sidecar = legacy + " --sidecar ${CLAUDE_PROJECT_DIR}/.claude/metrics/current-task.json --non-blocking";
  const commands = [legacy, sidecar, sidecar + " >/dev/null 2>&1 || true", legacy + " --local", "node tools/ai-metrics-record.mjs"];
  const hooks = { Stop: [{ hooks: commands.map(command => ({ type: "command", command })) }] };
  assert.deepEqual(normalizeClaudeManagedHooks(hooks).map(record => record.command).sort(), commands.slice(0, 3).sort());
});

for (const flag of ["--skip-hooks", "--skip-runtime"]) {
  test(`Claude ${flag} removes original legacy commands without claiming previously unowned settings`, t => {
    const { target, run } = installerFixture(t);
    run("install-kernel.mjs", "--merge-agents");
    const path = ".claude/settings.json";
    const settings = resolve(target, path);
    mkdirSync(dirname(settings), { recursive: true });
    const local = { type: "command", command: "node tools/local.mjs" };
    const legacy = { type: "command", command: "node ${CLAUDE_PROJECT_DIR}/scripts/ai-metrics-record.mjs --hook-event Stop --event-kind task_stop" };
    const other = { PreToolUse: [], PostToolUse: [{ matcher: "Write", hooks: [] }] };
    writeFileSync(settings, JSON.stringify({ localPreference: true, hooks: { ...other, Stop: [{ hooks: [legacy, local] }] } }));
    run("install-claude-adapter.mjs", "--profile", "daily", flag);
    const state = readJson(resolve(target, ".agent-spectrum-kernel/claude-install-state.json"));
    assert.ok(state.selected_skills.includes("ask-japanese-writing"));
    assert.equal(state.managed_partial_files[path], undefined);
    assert.equal(state.actual_installed_inventory.some(asset => asset.path === path), false);
    assert.deepEqual(readJson(settings), { localPreference: true, hooks: { ...other, Stop: [{ hooks: [local] }] } });
  });
}

test("Claude runtime diagnostics distinguish local and managed recorder commands", t => {
  const { target, run, attempt } = installerFixture(t);
  run("install-kernel.mjs", "--merge-agents");
  const local = resolve(target, "tools/scripts/ai-metrics-record.mjs");
  mkdirSync(dirname(local), { recursive: true });
  writeFileSync(local, "// local recorder\n");
  const settings = resolve(target, ".claude/settings.json");
  mkdirSync(dirname(settings), { recursive: true });
  const configure = command => writeFileSync(settings, JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command }] }] } }));
  configure("node tools/scripts/ai-metrics-record.mjs --team-report");
  run("install-claude-adapter.mjs", "--profile", "daily", "--skip-runtime");
  const diagnostics = () => {
    const doctor = JSON.parse(attempt("ask-doctor.mjs", "--runtime-probe", "--json").stdout);
    const smoke = JSON.parse(attempt("adapter-runtime-smoke.mjs", "--adapter", "claude", "--dry-run", "--json").stdout);
    return {
      doctor: doctor.runtimeProbe.failures.some(message => message.includes("hook executable is missing")),
      smoke: smoke.adapters[0].checks.some(entry => entry.id === "hook_executable" && entry.status === "fail"),
    };
  };
  assert.deepEqual(diagnostics(), { doctor: false, smoke: false });
  configure("node ${CLAUDE_PROJECT_DIR}/scripts/ai-metrics-record.mjs --hook-event Stop --event-kind task_stop");
  assert.deepEqual(diagnostics(), { doctor: true, smoke: true });
});

test("Claude keeps similarly named project hooks across detach, reinstall and skipped surfaces", t => {
  const { target, run } = installerFixture(t);
  const claude = (...args) => run("install-claude-adapter.mjs", ...args);
  run("install-kernel.mjs", "--merge-agents");
  claude("--profile", "daily");
  claude("--detach");
  const local = { hooks: { Stop: [{ hooks: [
    { type: "command", command: "node tools/local/ai-metrics-record.mjs --team-report" },
    { type: "command", command: "node tools/other.mjs" },
    { type: "command", command: "tools/ai-skills-metrics-record --local" },
  ] }] }, localPreference: true };
  const settings = resolve(target, ".claude/settings.json");
  const ownHooks = resolve(target, ".claude/hooks/hooks.json");
  mkdirSync(dirname(ownHooks), { recursive: true });
  const other = JSON.stringify({ hooks: { Stop: [{ hooks: [local.hooks.Stop[0].hooks[0]] }] } });
  writeFileSync(ownHooks, other);
  writeFileSync(settings, JSON.stringify(local));
  for (const flags of [[], ["--skip-hooks"], ["--skip-runtime"]]) {
    claude("--profile", "daily", ...flags);
    const current = readJson(settings);
    assert.equal(current.localPreference, true);
    assert.deepEqual(current.hooks.Stop[0], local.hooks.Stop[0]);
    assert.equal(JSON.stringify(current).includes("agent-spectrum-kernel:claude-adapter-hook"), !flags.length);
    claude("--detach");
    assert.deepEqual(readJson(settings), local);
    assert.equal(readFileSync(ownHooks, "utf8"), other);
  }
});

test("the profile difference uses the same disabled prompt and command options as reinstallation", async t => {
  const { inspectRepository, recommendFromFacts } = await import("./ask-setup.mjs");
  const { target, run } = installerFixture(t);
  run("install-kernel.mjs", "--merge-agents");
  run("install-codex-adapter.mjs", "--profile", "implementation", "--skip-prompts", "--skip-command");
  const inspection = await inspectRepository(target);
  const recommendation = recommendFromFacts({ inspection, adapter: "codex" });
  run("install-codex-adapter.mjs", "--profile", "implementation");
  const actual = readJson(resolve(target, ".agent-spectrum-kernel/codex-install-state.json"));
  assert.deepEqual(actual.selected_skills, inspection.ask.codex.selected_skills);
  assert.equal(recommendation.basis.profile_difference, undefined);
  assert.deepEqual(inspection.profiles.codex.find(p => p.profile === "implementation").selected_skills, actual.selected_skills);
});

function checkIdenticalLocalCopy(source, destination, statePath, attempt) {
  mkdirSync(dirname(destination), { recursive: true });
  const localCopy = readFileSync(source);
  writeFileSync(destination, localCopy);
  const result = attempt();
  assert.match(result.stderr, /unmanaged target file.*detach/u);
  assert.ok(result.stderr.includes(basename(destination)));
  assert.deepEqual(readFileSync(destination), localCopy);
  assert.equal(existsSync(statePath), false);
  rmSync(destination);
}

for (const [adapter, surface] of [["core", ""], ["codex", ".agents/"], ["claude", ".claude/"]]) {
  test(`${adapter}: detach ends ownership even when a later local copy matches the old file`, t => {
    const { target, run, attempt } = installerFixture(t);
    const core = adapter === "core";
    const installer = core ? "install-kernel.mjs" : `install-${adapter}-adapter.mjs`;
    const state = () => readJson(resolve(target, ".agent-spectrum-kernel", core ? "install-state.json" : `${adapter}-install-state.json`));
    if (!core) run("install-kernel.mjs", "--merge-agents");
    const include = core ? ["--skills", "ask-japanese-writing", "--merge-agents"] : ["--profile", "implementation"];
    const exclude = core ? ["--skills", "ui-ux-design", "--merge-agents"] : ["--profile", "observability"];
    run(installer, ...include);
    const files = [surface + "skills/ask-japanese-writing/SKILL.md"];
    if (adapter === "claude") files.push(claudeRule);
    const detachedFiles = files.map(path => [path, readFileSync(resolve(target, path))]);
    run(installer, "--detach");
    assert.equal(state().install_status, "detached");
    for (const [path, bytes] of detachedFiles) {
      assert.equal(existsSync(resolve(target, path)), false);
      mkdirSync(dirname(resolve(target, path)), { recursive: true });
      writeFileSync(resolve(target, path), bytes);
    }
    const unchanged = () => {
      for (const [path, bytes] of detachedFiles) assert.deepEqual(readFileSync(resolve(target, path)), bytes, path);
    };
    const prior = state();
    run(installer, "--detach");
    unchanged();
    assert.deepEqual(state(), prior);
    const collision = attempt(installer, ...include);
    assert.notEqual(collision.status, 0);
    assert.match(collision.stderr, /unmanaged target file.*detach/u);
    unchanged();
    if (!core) {
      const { plan } = definitions.find(entry => entry.adapter === adapter);
      const preview = plan({ profileName: "observability", previousState: prior });
      assert.ok(!preview.actualInstalledInventory.some(asset => files.includes(asset.path)));
    }
    for (const mode of [[], ["--prune"]]) {
      run(installer, ...exclude, ...mode);
      for (const path of files) assert.ok(!Object.hasOwn(state().managed_files, path));
      run(installer, "--detach");
      unchanged();
    }
  });
}

for (const { adapter, surface, plan, update } of definitions) {
  test(`${adapter}: reader-facing supplements work in a new project without widening retained choices`, () => {
    const manifest = readJson(resolve(root, "manifest.json"));
    for (const profileName of ["daily", "organizational", "full", "implementation", "investigation", "review"]) {
      const result = plan({ profileName });
      const selected = selection(result);
      for (const skill of additions) {
        assert.ok(selected.includes(skill), `${profileName} lacks ${skill}`);
        assert.equal(manifest.skill_planes[skill], "execution");
        assert.ok(manifest.skill_groups.delivery_quality.includes(skill));
        const entry = readFileSync(resolve(root, "skills", skill, "SKILL.md"), "utf8");
        const links = linkedReferences(entry);
        assert.ok(links.length, skill);
        if (skill === "ask-japanese-writing") links.push("references/check.mjs");
        for (const file of ["SKILL.md", ...links]) {
          assert.ok(result.projectedManagedAssets.some(({ path }) => path === `${surface}/skills/${skill}/${file}`), file);
          assert.ok(result.renderer_inputs.canonical.some(({ path }) => path === `skills/${skill}/${file}`), file);
        }
        if (selected.includes("skill-router")) {
          const route = manifest.routing.default_routes.find(r => r.primary === skill && r.optional_delivery);
          assert.ok(route?.signals.some(s => /[ぁ-ん]/u.test(s)), skill);
          assert.ok(route.signals.some(s => /^[A-Za-z]/u.test(s)), skill);
          assert.equal(result.routingFixtures.find(r => r.id === route.id)?.outcome, "available", skill);
        }
      }
      assert.equal(result.projectedManagedAssets.some(a => a.path === claudeRule), adapter === "claude");
      const previous = selected.filter(s => !additions.includes(s));
      const retained = update(profileName, {
        install_status: "installed", selected_profile: profileName, selected_skills: previous,
        selection_mode: ["daily", "organizational"].includes(profileName) ? "projection_pack" : "profile",
      }, true);
      assert.deepEqual(selection(retained), previous);
      assert.ok(!retained.projectedManagedAssets.some(a => a.path === claudeRule));
      for (const route of retained.routingFixtures.filter(r => additions.includes(r.selectedRoute ?? r.selected_route))) {
        assert.equal(route.outcome, "capability_missing");
      }
    }
    for (const profileName of adapter === "codex" ? ["minimal", "observability"] : ["observability"]) {
      const result = plan({ profileName });
      assert.ok(!selection(result).some(s => additions.includes(s)));
      assert.ok(!result.projectedManagedAssets.some(a => a.path === claudeRule));
    }
  });

  test(`${adapter}: UI skill and references are available without broadening non-UI profiles`, () => {
    for (const profileName of ["daily", "implementation", "investigation", "review", "organizational", "full"]) {
      const result = plan({ profileName });
      for (const name of ["SKILL.md", ...refs.map((ref) => `references/${ref}`)]) {
        assert.ok(result.projectedManagedAssets.some((asset) => asset.path === `${surface}/skills/ui-ux-design/${name}`), `${profileName}: ${name}`);
        assert.ok(result.renderer_inputs.canonical.some((input) => input.path === `skills/ui-ux-design/${name}`));
      }
      assert.ok(result.renderer_inputs.adapter_owned.some((input) => input.path === "scripts/skill-assets.mjs"));
    }
    assert.ok(!plan({ profileName: "observability" }).projectedManagedAssets.some((asset) => asset.path.includes("/ui-ux-design/")));
  });

  test(`${adapter}: reference install, update, conflict, retain, prune and rollback`, async (t) => {
    const workspace = realpathSync(mkdtempSync(resolve(tmpdir(), `ask-${adapter}-references-`)));
    t.after(() => rmSync(workspace, { recursive: true, force: true }));
    const home = resolve(workspace, "empty-home");
    mkdirSync(home);
    const env = { ...process.env, HOME: home, CODEX_HOME: resolve(home, ".codex"), CLAUDE_CONFIG_DIR: resolve(home, ".claude") };
    const source = resolve(workspace, "source");
    const target = resolve(workspace, "target");
    cpSync(root, source, { recursive: true, filter: (path) => ![".git", "node_modules"].some((name) => path === resolve(root, name) || path.startsWith(`${resolve(root, name)}/`)) });
    const run = (script, args, success = true) => {
      const result = spawnSync(process.execPath, [resolve(source, "scripts", script), ...args], { env, encoding: "utf8", timeout: 120000 });
      if (success) assert.equal(result.status, 0, `${result.error ?? ""}\n${result.stdout}\n${result.stderr}`);
      else assert.notEqual(result.status, 0);
      return result;
    };
    run("install-kernel.mjs", ["--target", target, "--merge-agents"]);
    const install = (extra = [], success = true) => run(`install-${adapter}-adapter.mjs`, ["--target", target, "--profile", "implementation", ...extra], success);
    const localSkill = resolve(target, surface, "skills/ask-japanese-writing/SKILL.md");
    mkdirSync(dirname(localSkill), {recursive: true});
    writeFileSync(localSkill, "Existing project-owned Japanese skill\n");
    const collision = install([], false);
    assert.match(collision.stderr, /unmanaged target file would be overwritten.*ask-japanese-writing/u);
    assert.equal(readFileSync(localSkill, "utf8"), "Existing project-owned Japanese skill\n");
    const statePath = resolve(target, `.agent-spectrum-kernel/${adapter}-install-state.json`);
    checkIdenticalLocalCopy(resolve(source, "skills/ask-japanese-writing/SKILL.md"), localSkill, statePath, () => install([], false));
    const design = "skills/ui-ux-design/SKILL.md";
    checkIdenticalLocalCopy(resolve(source, design), resolve(target, surface, design), statePath, () => install([], false));
    if (adapter === "claude") {
      checkIdenticalLocalCopy(resolve(source, "adapters/claude-code/project", claudeRule),
        resolve(target, claudeRule), statePath, () => install([], false));
    }
    install();
    // Compare the installed entries and every nested guide with the source,
    // independently of the installer's inventory and the developer's home.
    for (const skill of ["ui-ux-design", ...additions]) {
      const base = resolve(source, "skills", skill);
      const guides = readdirSync(resolve(base, "references"), { recursive: true, withFileTypes: true })
        .filter((file) => file.isFile()).map((file) => resolve(file.parentPath, file.name));
      for (const original of [resolve(base, "SKILL.md"), ...guides]) {
        const path = relativePath(source, original);
        const installed = readFileSync(resolve(target, surface, path));
        assert.deepEqual(installed, readFileSync(original), path);
        assert.doesNotMatch(installed.toString(), personalSkillHint, path);
      }
    }
    const checker = resolve(target, surface, "skills/ask-japanese-writing/references/check.mjs");
    const result = spawnSync(process.execPath, [checker, "--kind", "ui", "-"], {
      cwd: target, env, input: "送信\n[氏名]様", encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).warnings, [{rule: "placeholder", line: 2}]);
    const headings = spawnSync(process.execPath, [checker, "--kind", "heading", "-"], {
      cwd: target, env, input: "画面の主役を決める。\n毎時の風速", encoding: "utf8",
    });
    assert.equal(headings.status, 0, headings.stderr);
    assert.deepEqual(JSON.parse(headings.stdout).warnings, [{ rule: "trailing-punctuation", line: 1 }]);
    if (adapter === "claude") {
      const rule = resolve(target, claudeRule);
      const original = readFileSync(rule, "utf8");
      assert.match(original, /selected_skills/u);
      writeFileSync(rule, "Local rule\n");
      install([], false);
      assert.equal(readFileSync(rule, "utf8"), "Local rule\n");
      writeFileSync(rule, original);
    }
    const relative = `${surface}/skills/ui-ux-design/references/principles.md`;
    const destination = resolve(target, relative);
    const sourceRef = resolve(source, "skills/ui-ux-design/references/principles.md");
    const before = readFileSync(sourceRef, "utf8");
    const state = () => readJson(statePath);
    for (const ref of refs) assert.equal(readFileSync(resolve(target, `${surface}/skills/ui-ux-design/references/${ref}`), "utf8"), readFileSync(resolve(source, `skills/ui-ux-design/references/${ref}`), "utf8"));
    if (adapter === "codex") {
      const installed = state();
      assert.deepEqual(inspectCodexProjectionCanonicalInputs(target, installed.projection_plan, { selectedSkills: installed.selected_skills }), []);
      assert.deepEqual(inspectCodexDiscoverySkillAssets(target, installed), []);
    }
    const originalDigest = state().projection_plan.canonical_source_digest;
    writeFileSync(sourceRef, `${before}\nReference lifecycle regression.\n`);
    install();
    assert.notEqual(state().projection_plan.canonical_source_digest, originalDigest);
    assert.equal(readFileSync(destination, "utf8"), readFileSync(sourceRef, "utf8"));
    writeFileSync(destination, "Local user edit\n");
    if (adapter === "codex") {
      assert.ok(inspectCodexDiscoverySkillAssets(target, state()).some((finding) => finding.path === relative && finding.status === "hash_mismatch"));
    }
    install([], false);
    assert.equal(readFileSync(destination, "utf8"), "Local user edit\n");
    writeFileSync(destination, readFileSync(sourceRef, "utf8"));
    const restoreBytes = readFileSync(destination, "utf8");
    rmSync(sourceRef);
    install();
    assert.ok(state().managed_files[relative].kind.startsWith("stale_"));
    assert.ok(state().actual_installed_inventory.some((item) => item.path === relative && item.retained_stale));
    assert.ok(existsSync(destination));
    install(["--prune"]);
    assert.equal(existsSync(destination), false);
    assert.equal(Object.hasOwn(state().managed_files, relative), false);
    install(["--rollback"]);
    assert.equal(readFileSync(destination, "utf8"), restoreBytes);
    // The surviving entry still resolves all remaining relative references.
    assert.ok(existsSync(resolve(target, `${surface}/skills/ui-ux-design/SKILL.md`)));
  });
}


test("core: UI skill references are installed, retained safely, pruned and rollback-restored", async (t) => {
  const workspace = realpathSync(mkdtempSync(resolve(tmpdir(), "ask-core-references-")));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const source = resolve(workspace, "source");
  const target = resolve(workspace, "target");
  cpSync(root, source, { recursive: true, filter: (path) => ![".git", "node_modules"].some((name) => path === resolve(root, name) || path.startsWith(`${resolve(root, name)}/`)) });

  const run = (args, success = true) => {
    const result = spawnSync(process.execPath, [resolve(source, "scripts/install-kernel.mjs"), "--target", target, "--merge-agents", ...args], {
      encoding: "utf8",
      timeout: 120000,
    });
    if (success) assert.equal(result.status, 0, `${result.error ?? ""}\n${result.stdout}\n${result.stderr}`);
    else assert.notEqual(result.status, 0);
    return result;
  };

  const statePath = resolve(target, ".agent-spectrum-kernel/install-state.json");
  const localFile = "skills/ask-ui-build/references/rendered-checks.md";
  checkIdenticalLocalCopy(resolve(source, localFile), resolve(target, localFile), statePath,
    () => run(["--skills", "ask-ui-build"], false));
  run(["--skills", "ui-ux-design"]);
  const relative = "skills/ui-ux-design/references/principles.md";
  const destination = resolve(target, relative);
  const sourceRef = resolve(source, relative);
  const state = () => readJson(statePath);
  for (const ref of refs) {
    assert.equal(
      readFileSync(resolve(target, `skills/ui-ux-design/references/${ref}`), "utf8"),
      readFileSync(resolve(source, `skills/ui-ux-design/references/${ref}`), "utf8"),
    );
    assert.equal(state().managed_files[`skills/ui-ux-design/references/${ref}`].skill, "ui-ux-design");
  }

  const before = readFileSync(sourceRef, "utf8");
  writeFileSync(sourceRef, `${before}\nCore reference lifecycle regression.\n`);
  run(["--skills", "ui-ux-design"]);
  assert.equal(readFileSync(destination, "utf8"), readFileSync(sourceRef, "utf8"));

  writeFileSync(destination, "Local user edit\n");
  run(["--skills", "ui-ux-design"], false);
  assert.equal(readFileSync(destination, "utf8"), "Local user edit\n");
  writeFileSync(destination, readFileSync(sourceRef, "utf8"));

  const restoreBytes = readFileSync(destination, "utf8");
  rmSync(sourceRef);
  run(["--skills", "ui-ux-design"]);
  assert.equal(state().managed_files[relative].kind, "stale_skill");
  assert.ok(existsSync(destination));

  run(["--skills", "ui-ux-design", "--prune"]);
  assert.equal(existsSync(destination), false);
  assert.equal(Object.hasOwn(state().managed_files, relative), false);

  run(["--rollback"]);
  assert.equal(readFileSync(destination, "utf8"), restoreBytes);
});

// Browser automation transfers the function without its module scope.
// Simulate inheritance and replacement, not a layout engine.
function textCheckPage() {
  function element(left, right) {
    return {
      clientWidth: right - left, scrollWidth: right - left, clientHeight: 24, scrollHeight: 24,
      style: { setProperty(key, value) { this[key] = value; } },
      getBoundingClientRect: () => ({ left, right, top: 0, bottom: 24, width: right - left, height: 24 }),
    };
  }
  const body = element(0, 600);
  const label = element(0, 90);
  const field = element(100, 220);
  const matches = { label: [label], input: [field] };
  const context = {
    document: {
      body, documentElement: { clientWidth: 600, clientHeight: 400, scrollWidth: 600 },
      querySelectorAll: selector => matches[selector] ?? [],
    },
    getComputedStyle: node => ({
      visibility: "visible",
      fontSize: node.style["font-size"] ?? body.style["font-size"] ?? "14px",
    }),
  };
  body.contains = node => [body, label, field].includes(node);
  body.querySelectorAll = () => [label, field];
  const start = runInNewContext(`(${startTextCheck})`, context);
  return { start, body, label, field, matches };
}

test("ordinary inspection leaves styles alone and separates local overflow from page width", () => {
  const { start, label, field } = textCheckPage();
  label.scrollWidth += 7;
  const read = start({ targets: ["label", "input"] });
  const result = read();
  assert.equal(label.style["font-size"], undefined);
  assert.equal(result.pageOverflowX, 0);
  assert.equal(result.targets[0].overflowX, 7);
  field.getBoundingClientRect = () => ({ left: 0, right: 0, top: 0, bottom: 0 });
  assert.equal(read().targets[1].status, "no-visible-box");
});

test("sample before any write, then measure actual sizes again after style and node changes", () => {
  const { start, label, matches } = textCheckPage();
  const read = start({ targets: ["label", "input"], scale: 1.5 });
  assert.equal(read().targets[0].actualPx, 21);
  assert.equal(read().targets[1].status, "measured");
  label.style["font-size"] = "14px";
  matches.input = [{ ...matches.input[0] }];
  assert.equal(read().targets[0].status, "scale-mismatch");
  assert.equal(read().targets[1].status, "replaced");
  matches.label = [];
  assert.equal(read().targets[0].status, "missing");
});

test("invalid or ambiguous input never partially scales a page", () => {
  const { start, label, field, body, matches } = textCheckPage();
  matches.control = [label, field];
  for (const targets of [[], ["label", "unknown"], ["control"]]) {
    assert.throws(() => start({ targets, scale: 2 }));
  }
  assert.throws(() => start({ targets: ["label"], scale: Infinity }));
  assert.equal(body.style["font-size"], undefined);
});
