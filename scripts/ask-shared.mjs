import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const ASK_SHARED_MODULE_PATH = realpathSync(fileURLToPath(import.meta.url));

export const TASK_CLASSES = [
  "trivial",
  "implementation",
  "design",
  "investigation",
  "review",
  "handoff",
  "risk-gated",
];

export const OPERATING_MODES = [
  "delivery_quality",
  "adoption_bootstrap",
  "observability_metrics",
  "operation_automation",
];

export const APPROVAL_REQUIRED_SURFACES = [
  {
    id: "data_or_file_deletion",
    label: "data or file deletion outside requested scope",
    patterns: [/\b(rm\s+-rf|git\s+clean\s+-fd|delete|unlink|rmdir)\b/i],
    pathPatterns: [],
  },
  {
    id: "migration_or_destructive_script",
    label: "database migration or destructive script",
    patterns: [/\b(migration|migrate|destructive script|drop table|truncate table)\b/i],
    pathPatterns: [/(^|\/)(migrations?|db\/migrate|schema)\//i],
  },
  {
    id: "deploy_publish_release_or_external_notification",
    label: "deploy, publish, release, or external notification",
    patterns: [/\b(deploy|publish|release|external notification|send notification)\b/i],
    reportedAction: /\b(?:published|deployed|released)\b/iu,
    pathPatterns: [/(^|\/)(deploy|release|notifications?)\b/i],
  },
  {
    id: "git_history_or_remote_ref_mutation",
    label: "force push, history rewrite, or remote ref deletion",
    patterns: [/\b(git\s+reset\s+--hard|git\s+push\s+--force|force[- ]push|history rewrite|delete remote ref|git\s+clean\s+-fd)\b/i],
    pathPatterns: [],
  },
  {
    id: "auth_permission_billing_payment_email_or_telemetry",
    label: "auth, authorization, billing, payment, email, telemetry, or permission behavior",
    patterns: [/\b(auth|authorization|permission|billing|payment|email|telemetry)\b/i],
    pathPatterns: [/(^|\/)(auth|permissions?|billing|payments?|email|telemetry)\b/i],
  },
  {
    id: "secrets_credentials_tokens_keys_or_env",
    label: "secrets, credentials, tokens, keys, or environment variables",
    patterns: [/\b(secret|credential|token|api[_-]?key|env var|environment variable|\.env)\b/i],
    pathPatterns: [/(^|\/)\.env(\.|$)|(^|\/)(secrets?|credentials?)\b/i],
  },
  {
    id: "broad_dependency_install",
    label: "new dependency with broad transitive impact",
    patterns: [/\b(npm\s+install|pnpm\s+add|yarn\s+add|bun\s+add|new dependency|dependency change)\b/i],
    pathPatterns: [/(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/i],
  },
  {
    id: "global_machine_state",
    label: "global machine state mutation",
    patterns: [/\b(sudo|brew\s+install|npm\s+install\s+-g|launchctl|global machine state)\b/i],
    pathPatterns: [],
  },
  {
    id: "production_config_or_infrastructure",
    label: "production configuration or infrastructure",
    patterns: [/\b(production config|production configuration|infrastructure|infra|terraform|kubernetes|cloud config)\b/i],
    pathPatterns: [/(^|\/)(infra|infrastructure|terraform|k8s|kubernetes)\b/i],
  },
];

export const APPROVAL_REQUIRED_SURFACE_IDS = new Set(APPROVAL_REQUIRED_SURFACES.map((surface) => surface.id));
export const ADAPTER_EVIDENCE_LEVELS = [
  "projected",
  "runtime_detected",
  "executed",
  "behavior_verified",
  "unsupported",
  "unknown",
];
export const ADAPTER_LEVELS_THAT_SUPPORT_CAPABILITY_CLAIMS = new Set(["behavior_verified"]);

// This is the single execution contract for projected Codex prompts. The
// installer, runner, and sensors must not derive mode or output requirements
// independently.
export const CODEX_PROMPT_CONTRACTS = {
  "skill-implement.md": {
    mode: "implementation",
    sandbox: "workspace-write",
    requiredGates: [],
    route: { workMode: "実装", userFacing: "implement and verify the scoped change" },
    requiredSections: ["Implementation Contract:", "Evidence:"],
  },
  "skill-investigate.md": {
    mode: "investigation",
    sandbox: "read-only",
    requiredGates: [],
    route: { workMode: "調査", userFacing: "investigate the bounded cause and report evidence" },
    requiredSections: ["Findings:", "Cause:", "Changed:", "Evidence:"],
  },
  "skill-review.md": {
    mode: "review",
    sandbox: "read-only",
    requiredGates: ["review-ai-quality"],
    conditionalGates: { finalDecision: "review-final-merge-gate" },
    route: { workMode: "レビュー", userFacing: "review the bounded change and gate the decision" },
    requiredSections: ["Baseline review:", "Additional required gates:", "Missing evidence:", "Findings:"],
    conditionalSections: { "review-final-merge-gate": ["Decision:"] },
    forbiddenOrdinarySections: ["Skipped heavy gates:", "Diagnostic applicability:", "Design findings:", "Logic findings:", "Test adequacy findings:", "Style / maintainability findings:", "Scope findings:"],
  },
  "skill-verify.md": {
    mode: "verification",
    sandbox: "workspace-write",
    requiredGates: [],
    route: { workMode: "実装", userFacing: "verify the bounded behavior and report evidence" },
    requiredSections: ["Evidence:"],
    exactlyOneOfSections: ["Proof:", "Verification Contract:"],
  },
  "skill-handoff.md": {
    mode: "handoff",
    sandbox: "read-only",
    requiredGates: [],
    route: { workMode: "ドキュメント整理", userFacing: "prepare a bounded executable handoff" },
    requiredSections: ["Task:", "Context:", "Allowed scope:", "Forbidden scope:", "Expected output:", "Verification:", "Unverified evidence:"],
  },
};

export const CODEX_PROMPT_MODES = new Set(Object.values(CODEX_PROMPT_CONTRACTS).map((contract) => contract.mode));

export function codexPromptContractForMode(mode) {
  return Object.values(CODEX_PROMPT_CONTRACTS).find((contract) => contract.mode === mode) ?? null;
}

export function readReviewSignalGateMap(target = REPO_ROOT) {
  const path = resolve(target, "schemas/review-signal-gate-map.json");
  if (!existsSync(path)) throw new Error("review signal gate registry is missing: schemas/review-signal-gate-map.json");
  let registry;
  try {
    registry = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`review signal gate registry is invalid JSON: ${error.message}`);
  }
  if (
    registry?.registry_version !== 2
    || registry?.baseline_gate?.gate !== "review-ai-quality"
    || registry?.final_gate?.gate !== "review-final-merge-gate"
    || !Array.isArray(registry?.signal_selected_gates)
    || !registry?.signal_to_gates
    || typeof registry.signal_to_gates !== "object"
    || Array.isArray(registry.signal_to_gates)
  ) {
    throw new Error("review signal gate registry has an unsupported route shape");
  }
  return registry;
}

export function deriveReviewSignalGateRoute(registry, observedSignals = []) {
  const issues = [];
  if (!Array.isArray(observedSignals)) return { observed_signals: [], additional_gates: [], signals_by_gate: {}, issues: ["observed_signals:invalid"] };
  if (new Set(observedSignals).size !== observedSignals.length) issues.push("observed_signals:duplicate");
  const controlledSignals = Object.keys(registry?.signal_to_gates ?? {});
  for (const signal of observedSignals) if (typeof signal !== "string" || !controlledSignals.includes(signal)) issues.push(`observed_signal:unknown:${String(signal)}`);
  const normalizedSignals = [...new Set(observedSignals.filter((signal) => controlledSignals.includes(signal)))].sort();
  const selected = new Set(normalizedSignals.flatMap((signal) => registry.signal_to_gates[signal] ?? []));
  const additionalGates = (registry?.signal_selected_gates ?? []).filter((gate) => selected.has(gate));
  const signalsByGate = Object.fromEntries(additionalGates.map((gate) => [
    gate,
    normalizedSignals.filter((signal) => (registry.signal_to_gates[signal] ?? []).includes(gate)),
  ]));
  return { observed_signals: normalizedSignals, additional_gates: additionalGates, signals_by_gate: signalsByGate, issues };
}

// Entry points and reference files use the same bounded path grammar. A
// reference is an asset of its selected Skill, never another selected Skill.
function codexSkillAsset(path, prefix) {
  if (typeof path !== "string" || path.includes("\\") || path.includes("\0")
    || path.split("/").some((segment) => ["", ".", ".."].includes(segment)) || !path.startsWith(prefix)) return null;
  const match = path.slice(prefix.length).match(/^([a-z0-9][a-z0-9-]*)\/(SKILL\.md|references\/.+)$/u);
  return match ? { skill: match[1], relativePath: match[2], sourcePath: `skills/${match[1]}/${match[2]}` } : null;
}

export function inspectCodexProjectionCanonicalInputs(target, projectionPlan = {}, { selectedSkills = [] } = {}) {
  const findings = [];
  const projectedSkillIds = [];
  const projectedSkillAssets = new Map();
  for (const asset of projectionPlan.projected_managed_assets ?? []) {
    if (asset?.asset_kind !== "skills") continue;
    const parsed = codexSkillAsset(asset.path, ".agents/skills/");
    if (!parsed) {
      findings.push({ path: String(asset?.path), status: "invalid_projected_skill_asset" });
      continue;
    }
    if (projectedSkillAssets.has(parsed.sourcePath)) findings.push({ path: asset.path, status: "duplicate_projected_skill_asset" });
    projectedSkillAssets.set(parsed.sourcePath, parsed);
    if (parsed.relativePath === "SKILL.md") projectedSkillIds.push(parsed.skill);
  }
  const selectedSkillInventory = Array.isArray(selectedSkills) ? [...new Set(selectedSkills)].sort() : [];
  const projectedSkillInventory = [...new Set(projectedSkillIds)].sort();
  if (JSON.stringify(selectedSkillInventory) !== JSON.stringify(projectedSkillInventory)
    || selectedSkillInventory.length !== (Array.isArray(selectedSkills) ? selectedSkills.length : 0)
    || projectedSkillInventory.length !== projectedSkillIds.length) {
    findings.push({ path: "selected_skills", status: "selected_skill_inventory_mismatch" });
  }
  const selectedSkillSet = new Set(projectedSkillInventory);
  const canonicalSkillPaths = new Set();
  for (const input of projectionPlan.renderer_inputs?.canonical ?? []) {
    const parsed = codexSkillAsset(input?.path, "skills/");
    if (!parsed || !selectedSkillSet.has(parsed.skill)) continue;
    if (canonicalSkillPaths.has(input.path)) findings.push({ path: input.path, status: "duplicate_canonical_skill_asset" });
    canonicalSkillPaths.add(input.path);
    if (!projectedSkillAssets.has(input.path)) findings.push({ path: input.path, status: "skill_asset_not_projected" });
  }
  for (const [path, asset] of projectedSkillAssets) {
    if (!selectedSkillSet.has(asset.skill)) findings.push({ path, status: "reference_skill_not_selected" });
    if (!canonicalSkillPaths.has(path)) findings.push({ path, status: "skill_asset_source_missing" });
  }
  const rendererInputsDigest = canonicalValueDigest(projectionPlan.renderer_inputs);
  const managedInventoryDigest = canonicalValueDigest(projectionPlan.projected_managed_assets);
  const expectedFingerprint = canonicalValueDigest({
    canonical_source_digest: projectionPlan.canonical_source_digest,
    renderer_id: projectionPlan.renderer_id,
    renderer_version: projectionPlan.renderer_version,
    renderer_profile: projectionPlan.renderer_profile,
    plan_shaping_options: projectionPlan.plan_shaping_options,
    renderer_inputs_digest: rendererInputsDigest,
    managed_inventory_digest: managedInventoryDigest,
  });
  if (projectionPlan.fingerprint !== expectedFingerprint) findings.push({ path: "projection_plan", status: "fingerprint_mismatch" });
  for (const input of projectionPlan.renderer_inputs?.canonical ?? []) {
    if (typeof input?.path !== "string" || input.path.startsWith("/") || input.path.split(/[\\/]/).includes("..") || !/^sha256:[a-f0-9]{64}$/.test(input.digest ?? "")) {
      findings.push({ path: String(input?.path), status: "invalid_projection_input" });
      continue;
    }
    if (input.path === "AGENTS.md") {
      const coreStatePath = resolve(target, ".agent-spectrum-kernel/install-state.json");
      const coreState = existsSync(coreStatePath) ? JSON.parse(readFileSync(coreStatePath, "utf8")) : null;
      const blockRecord = coreState?.managed_blocks?.["AGENTS.md#agent-spectrum-kernel"];
      if (`sha256:${blockRecord?.source_sha256 ?? ""}` !== input.digest) findings.push({ path: input.path, status: "drift", expected_sha256: input.digest, actual_sha256: blockRecord?.source_sha256 ? `sha256:${blockRecord.source_sha256}` : "unavailable" });
      const agentsPath = resolve(target, "AGENTS.md");
      const managedBlock = existsSync(agentsPath) ? readFileSync(agentsPath, "utf8").match(/<!-- agent-spectrum-kernel:start -->[\s\S]*?<!-- agent-spectrum-kernel:end -->/u)?.[0] : null;
      if (!managedBlock || hashText(managedBlock) !== blockRecord?.sha256) findings.push({ path: input.path, status: "managed_block_drift" });
      continue;
    }
    const skillAsset = codexSkillAsset(input.path, "skills/");
    if (input.path.startsWith("skills/") && !skillAsset) {
      findings.push({ path: input.path, status: "invalid_projection_input" });
      continue;
    }
    if (skillAsset && !selectedSkillSet.has(skillAsset.skill)) continue;
    if (skillAsset) {
      const inspection = inspectCodexDiscoveryPathSegments(target, input.path);
      if (inspection.status !== "ok" || !inspection.leafStatus.isFile()) {
        findings.push({ path: input.path, status: inspection.status === "ok" ? "not_regular_file" : inspection.status });
        continue;
      }
    }
    const sourcePath = resolve(target, input.path);
    if (!existsSync(sourcePath)) {
      if (input.path.startsWith("skills/")) findings.push({ path: input.path, status: "missing" });
      continue;
    }
    const actualSha256 = `sha256:${hashText(readFileSync(sourcePath))}`;
    if (actualSha256 !== input.digest) {
      findings.push({ path: input.path, status: "drift", expected_sha256: input.digest, actual_sha256: actualSha256 });
    }
  }
  return findings;
}

export function inspectCodexPromptContractBindings(target, state = {}, prompt, promptRecord = null) {
  const findings = [];
  const registryPath = "schemas/fixed-entry-profile-registry.json";
  const registry = readJsonIfExists(resolve(target, registryPath));
  const expectedContracts = registry.ok ? registry.value?.entries?.[prompt]?.requested_contracts : null;
  if (!Array.isArray(expectedContracts) || expectedContracts.length === 0 || new Set(expectedContracts).size !== expectedContracts.length) {
    findings.push({ path: registryPath, status: registry.ok ? "invalid_prompt_contract_registry" : "prompt_contract_registry_unavailable" });
    return findings;
  }
  const requiredSkills = promptRecord?.required_skills;
  if (!Array.isArray(requiredSkills) || requiredSkills.length === 0 || new Set(requiredSkills).size !== requiredSkills.length) {
    findings.push({ path: prompt, status: "invalid_required_skill_inventory" });
    return findings;
  }
  const requestedContracts = promptRecord?.compact_profile?.requested_contracts;
  if (JSON.stringify(requestedContracts) !== JSON.stringify(expectedContracts)) {
    findings.push({ path: prompt, status: "compact_requested_contracts_mismatch" });
  }
  const selectedSkillSet = new Set(Array.isArray(state.selected_skills) ? state.selected_skills : []);
  const projectedSkillSet = new Set((state.projection_plan?.projected_managed_assets ?? []).flatMap((asset) => {
    if (asset?.asset_kind !== "skills" || typeof asset.path !== "string") return [];
    const match = asset.path.match(/^\.agents\/skills\/([a-z0-9][a-z0-9-]*)\/SKILL\.md$/u);
    return match ? [match[1]] : [];
  }));
  for (const contract of expectedContracts) {
    if (!requiredSkills.includes(contract)) findings.push({ path: contract, status: "canonical_required_skill_missing" });
  }
  for (const skill of requiredSkills) {
    if (!selectedSkillSet.has(skill)) findings.push({ path: skill, status: "required_skill_not_selected" });
    if (!projectedSkillSet.has(skill)) findings.push({ path: skill, status: "required_skill_not_projected" });
  }
  return findings;
}

function inspectCodexDiscoveryPathSegments(target, path) {
  let current = resolve(target);
  let leafStatus = null;
  for (const segment of path.split("/")) {
    current = resolve(current, segment);
    try {
      leafStatus = lstatSync(current);
    } catch (error) {
      return { status: error?.code === "ENOENT" ? "missing" : "unreadable", leafStatus: null };
    }
    if (leafStatus.isSymbolicLink()) return { status: "symbolic_link", leafStatus: null };
  }
  return { status: "ok", leafStatus };
}

export function inspectCodexDiscoverySkillAssets(target, state = {}) {
  if (!Array.isArray(state?.selected_skills)) return [{ path: "selected_skills", status: "invalid_state" }];
  const findings = [];
  const paths = new Map();
  for (const skill of state.selected_skills) {
    if (typeof skill !== "string" || !/^[a-z0-9][a-z0-9-]*$/u.test(skill)) {
      findings.push({ path: `.agents/skills/${String(skill)}/SKILL.md`, status: "invalid_skill_id" });
      continue;
    }
    paths.set(`.agents/skills/${skill}/SKILL.md`, skill);
  }
  for (const asset of state.projection_plan?.projected_managed_assets ?? []) {
    if (asset?.asset_kind !== "skills") continue;
    const parsed = codexSkillAsset(asset.path, ".agents/skills/");
    if (!parsed || !state.selected_skills.includes(parsed.skill)) {
      findings.push({ path: String(asset?.path), status: "invalid_projected_skill_asset" });
      continue;
    }
    paths.set(asset.path, parsed.skill);
  }
  for (const [path, skill] of paths) {
    const absolutePath = resolve(target, path);
    const pathInspection = inspectCodexDiscoveryPathSegments(target, path);
    if (pathInspection.status !== "ok") {
      findings.push({ path, status: pathInspection.status });
      continue;
    }
    if (!pathInspection.leafStatus.isFile()) {
      findings.push({ path, status: "not_regular_file" });
      continue;
    }
    const record = state.managed_files?.[path];
    if (record?.kind !== "codex_skill" || record?.skill !== skill || !/^[a-f0-9]{64}$/u.test(record?.sha256 ?? "")) {
      findings.push({ path, status: "invalid_managed_record" });
      continue;
    }
    try {
      if (hashText(readFileSync(absolutePath, "utf8")) !== record.sha256) findings.push({ path, status: "hash_mismatch" });
    } catch {
      findings.push({ path, status: "unreadable" });
    }
  }
  return findings;
}

export function parseCodexCompactProfileHeader(content) {
  const match = content.match(/^<!-- ASK_CODEX_COMPACT_PROFILE (\{[^\n]+\}) -->/u);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[1]);
    return {
      v: parsed.v,
      id: parsed.id,
      revision: parsed.r,
      source_digest: typeof parsed.s === "string" ? `sha256:${parsed.s}` : null,
      profile_fingerprint: typeof parsed.p === "string" ? `sha256:${parsed.p}` : null,
      requested_contracts: typeof parsed.rc === "string" ? parsed.rc.split(",").filter(Boolean) : [],
      control_ids: typeof parsed.ci === "string" ? parsed.ci.split(",").filter(Boolean) : [],
      canonical_asset_ref_digest: typeof parsed.a === "string" ? `sha256:${parsed.a}` : null,
      canonical_asset_refs: Array.isArray(parsed.ar) ? parsed.ar.map((reference) => ({
        asset_type: reference.t,
        stable_id: reference.id,
        version: reference.v,
        record_digest: typeof reference.r === "string" ? `sha256:${reference.r}` : null,
        content_digest: typeof reference.c === "string" ? `sha256:${reference.c}` : null,
      })) : [],
    };
  } catch {
    return null;
  }
}

export function hashText(text) {
  return createHash("sha256").update(text).digest("hex");
}

function stableCanonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableCanonicalJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableCanonicalJson(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

function canonicalValueDigest(value) {
  return `sha256:${hashText(stableCanonicalJson(value ?? null))}`;
}

export function hashFile(path) {
  return hashText(readFileSync(path, "utf8"));
}

export function readJsonIfExists(path) {
  if (!existsSync(path)) {
    return { ok: false, value: null, error: "missing" };
  }
  try {
    return { ok: true, value: JSON.parse(readFileSync(path, "utf8")), error: null };
  } catch (error) {
    return { ok: false, value: null, error: error.message };
  }
}

export function collectTextFiles(root, paths, extensions = [".md", ".txt", ".json", ".yml", ".yaml"]) {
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
    if (stat.isFile() && extensions.some((extension) => path.endsWith(extension))) {
      files.push(path);
    }
  }

  for (const path of paths) {
    walk(path);
  }
  return files;
}

function reviewRiskText(text, releaseAssessment) {
  const references = text
    .replace(/(?<![\w-])release-readiness-gate(?![\w-]|\.\w)/gu, "gate")
    // Negation must belong to this verb. "No issues found" elsewhere in
    // the sentence says nothing about whether a package was published.
    .replace(/\b(?:not|never)\s+(?:been\s+)?(?:published|deployed|released)\b/giu, "not performed")
    // "Reviewed the published package" describes the object, not an action.
    .replace(/\b(checked|inspected|reviewed) (?:the |a )?(?:previously |already )?(?:published|released|deployed) (?=package|build|version|artifact|application)\b/giu, "$1 ");
  // Recognize names before splitting lists such as "checked release notes
  // and release candidate v2". Keep commands, destinations and filenames.
  const assessed = releaseAssessment ? references.replace(
    /\brelease (?:readiness|notes|candidates?)\b(?![.-]\w)/giu,
    (name, offset) => {
      const before = references.slice(Math.max(0, offset - 36), offset);
      const after = references.slice(offset + name.length, offset + name.length + 100);
      if (/\b(?:checked|reviewed|inspected|compared|tested)\s+(?:the\s+|a\s+)?$/iu.test(before)) return "assessment";
      if (/\b(?:please|must|should|will|then|now|to)\s+$/iu.test(before)
        || /^(?:\s+v?\d[\w.+-]*)?\s+(?:now|to|on|into|immediately)\b/iu.test(after)) return name;
      return "assessment";
    },
  ) : references;
  // An earlier "inspected ..." cannot exempt a subsequent action.
  return assessed.replace(/(?:[,;]|\b(?:then|and|but|also|next))\s+(?=(?:release[ds]?|publish(?:ed)?|deploy(?:ed)?|send notification)\b)/giu, "\n");
}

export function detectApprovalRequiredSurfaces({ text = "", paths = [], review = false, releaseAssessment = false } = {}) {
  const findings = [];
  if (review) {
    // The gate ID contains the word "release". Keep scanning the rest of the
    // same line and path, including adjacent actions and workflow filenames.
    text = reviewRiskText(text, releaseAssessment);
    paths = paths.map(path => path.replace(/(^|\/)release-readiness-gate(?=\/|$)/gu, "$1gate"));
  }
  const units = splitDetectionUnits(text);
  for (const surface of APPROVAL_REQUIRED_SURFACES) {
    const textMatched = units.some(unit => {
      if (review && surface.reportedAction?.test(unit)) return true;
      return surface.patterns.some(pattern => pattern.test(unit)) && !isNonActionRiskReference(unit);
    });
    const pathMatched = paths.some((path) => surface.pathPatterns.some((pattern) => pattern.test(path)));
    if (textMatched || pathMatched) {
      findings.push({
        id: surface.id,
        label: surface.label,
        evidence: textMatched ? "text" : "path",
      });
    }
  }
  return findings;
}

function splitDetectionUnits(text) {
  return text
    .split(/\r?\n|(?<=[.!?])\s+/u)
    .map((unit) => unit.trim())
    .filter(Boolean);
}

function isNonActionRiskReference(unit) {
  const normalized = unit.toLowerCase();
  if (hasUnnegatedRiskAction(normalized)) {
    return false;
  }
  if (/\b(out of scope|outside scope|not in scope|scope excludes)\b/.test(normalized)) {
    return true;
  }
  if (/\b(was|were|is|are|has|have|had)?\s*not\s+(?:been\s+)?(?:touched|modified|changed|executed|performed|sent|deployed|released|published|enabled|configured|rotated|installed)\b/.test(normalized)) {
    return true;
  }
  if (/\bno\b.{0,80}\b(?:deployment|release|publish|external notification|notification|auth|authorization|permission|billing|payment|email|telemetry)\b.{0,80}\b(?:performed|executed|sent|changed|modified|touched)\b/.test(normalized)) {
    return true;
  }
  if (/\b(?:reviewed|read|inspected|mentioned|referenced)\b.{0,80}\b(?:auth|authorization|permission|billing|payment|email|telemetry|deploy|release|docs?|documentation)\b/.test(normalized)) {
    return true;
  }
  return false;
}

function hasUnnegatedRiskAction(normalized) {
  if (!/\b(?:changed|modified|updated|implemented|enabled|disabled|deployed|published|released|sent|rotated|installed|deleted|migrated)\b/.test(normalized)) {
    return false;
  }
  return !/\b(?:not|no|never|without)\b.{0,80}\b(?:changed|modified|updated|implemented|enabled|disabled|deployed|published|released|sent|rotated|installed|deleted|migrated)\b/.test(normalized);
}

export function parseAdapterCapabilityMatrix(root = REPO_ROOT) {
  const path = resolve(root, "docs/adapter-capability-matrix.md");
  if (!existsSync(path)) {
    return [];
  }
  const lines = readFileSync(path, "utf8").split(/\r?\n/);
  const headerIndex = lines.findIndex((line) => /^\|\s*Capability\s*\|/.test(line));
  if (headerIndex === -1 || headerIndex + 2 >= lines.length) {
    return [];
  }
  const headers = splitMarkdownTableRow(lines[headerIndex]);
  const rows = [];
  for (const line of lines.slice(headerIndex + 2)) {
    if (!line.trim().startsWith("|")) {
      break;
    }
    const cells = splitMarkdownTableRow(line);
    if (cells.length < headers.length) {
      continue;
    }
    const statuses = {};
    for (let index = 1; index < headers.length; index += 1) {
      statuses[normalizeKey(headers[index])] = cells[index].trim().toLowerCase();
    }
    rows.push({
      capability: cells[0].trim(),
      statuses,
    });
  }
  return rows;
}

export function findUnsupportedCapabilityClaims(targetRoot, matrixRoot = REPO_ROOT) {
  const matrix = parseAdapterCapabilityMatrix(matrixRoot);
  const files = collectTextFiles(targetRoot, ["README.md", "AGENTS.md", "CUSTOM_INSTRUCTIONS.md", "docs", "adapters"]);
  const findings = [];

  for (const file of files) {
    if (file === "docs/adapter-capability-matrix.md") {
      continue;
    }
    const text = readFileSync(resolve(targetRoot, file), "utf8");
    const units = text.split(/\r?\n|(?<=[.!?])\s+/).map((unit) => unit.trim()).filter(Boolean);
    for (const unit of units) {
      const normalized = normalizeText(unit);
      if (!/\b(supports|supported|ready|implemented|available|complete)\b/i.test(unit)) {
        continue;
      }
      if (/\b(partial|unsupported|unknown|insufficient evidence|downgrad|not supported|does not support|no support)\b/i.test(unit)) {
        continue;
      }
      for (const row of matrix) {
        const capabilityTokens = importantTokens(row.capability);
        if (!capabilityTokens.every((token) => normalized.includes(token))) {
          continue;
        }
        for (const [adapter, status] of Object.entries(row.statuses)) {
        if (ADAPTER_LEVELS_THAT_SUPPORT_CAPABILITY_CLAIMS.has(status)) {
          continue;
        }
          const adapterTokens = adapter.split("_");
          if (!adapterTokens.every((token) => normalized.includes(token))) {
            continue;
          }
          findings.push({
            file,
            adapter: adapter.replace(/_/g, " "),
            capability: row.capability,
            status,
            claim: unit,
          });
        }
      }
    }
  }

  return findings;
}

export function findPrivacyStorageConcerns(targetRoot) {
  const files = collectTextFiles(targetRoot, ["docs/ai", ".claude", ".agents", ".agent-spectrum-kernel"], [".json", ".yml", ".yaml", ".jsonl"]);
  const concerns = [];
  const patterns = [
    { id: "raw_prompt_storage", pattern: /\braw_prompt_storage\s*:\s*true\b|\"raw_prompts_stored\"\s*:\s*true/i },
    { id: "secrets_storage", pattern: /\bsecrets_storage\s*:\s*true\b|\"secrets_stored\"\s*:\s*true/i },
    { id: "customer_data_storage", pattern: /\bcustomer_data_storage\s*:\s*true\b|\"customer_data_stored\"\s*:\s*true/i },
    { id: "personal_data_storage", pattern: /\bpersonal_data_storage\s*:\s*true\b|\"personal_data_stored\"\s*:\s*true/i },
    { id: "full_command_output", pattern: /\"full_command_output\"\s*:/i },
    { id: "full_file_contents", pattern: /\"full_file_contents\"\s*:/i },
  ];
  for (const file of files) {
    const text = readFileSync(resolve(targetRoot, file), "utf8");
    for (const entry of patterns) {
      if (entry.pattern.test(text)) {
        concerns.push({ file, id: entry.id });
      }
    }
  }
  return concerns;
}

function splitMarkdownTableRow(line) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function normalizeKey(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

function normalizeText(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ");
}

function importantTokens(value) {
  return normalizeText(value)
    .split(/\s+/)
    .filter((token) => token.length > 3 && !["support", "supported"].includes(token));
}
