import { readInstructionSourceSnapshot } from "./instruction-source-version.mjs";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";

export const LIFECYCLE_SCHEMA_VERSION = 3;
export const MANAGED_START = "<!-- agent-spectrum-kernel:start -->";
export const MANAGED_END = "<!-- agent-spectrum-kernel:end -->";
export const CORE_IMMUTABLE_CONTRACT_ASSETS = Object.freeze([
  "docs/adapter-conformance-contract.md",
  "docs/agent-session-state-contract.md",
  "docs/claim-evidence-status-contract.md",
  "docs/claim-evidence-status-contract.md",
  "docs/debt-lifecycle-contract.md",
  "docs/execution-envelope-contract.md",
  "docs/finding-intake.md",
  "docs/lifecycle-artifact-contract.md",
  "docs/lifecycle-traceability-contract.md",
  "docs/metrics-event-contract.md",
  "docs/observability-runtime-contract.md",
  "docs/operation-automation-contract.md",
  "docs/review-finding-contract.md",
  "docs/skill-effectiveness-evaluation-contract.md",
  "docs/stack-implementation-overlay-contract.md",
  "docs/verification-proof-policy-contract.md",
  "schemas/adapter-runtime-event.schema.json",
  "schemas/architecture-model.schema.json",
  "schemas/claim-evidence-status.schema.json",
  "schemas/claim-evidence-status.schema.json",
  "schemas/compact-profile-control-map.json",
  "schemas/fixed-entry-profile-registry.json",
  "schemas/metrics-event.schema.json",
  "schemas/execution-envelope.schema.json",
  "schemas/execution-envelope-record.schema.json",
  "schemas/codex-risk-action.schema.json",
  "schemas/codex-risk-approval-request.schema.json",
  "schemas/codex-risk-approval.schema.json",
  "schemas/effectiveness-decision-vocabulary.schema.json",
  "schemas/normalized-event-schema-registry.json",
  "schemas/review-finding.schema.json",
  "schemas/skill-effectiveness-outcome.schema.json",
  "schemas/verification-proof-policy.schema.json",
]);
export const CORE_IMMUTABLE_RUNTIME_ASSETS = Object.freeze([
  "scripts/json-schema-validation.mjs",
  "scripts/semantic-id.mjs",
  "scripts/skill-effectiveness-outcome.mjs",
]);
export const CORE_OWNED_IMMUTABLE_ASSETS = Object.freeze([
  ...CORE_IMMUTABLE_CONTRACT_ASSETS,
  ...CORE_IMMUTABLE_RUNTIME_ASSETS,
]);

// An unqualified update refreshes the active selection. Only a new installation
// or an explicit profile/override adopts the contents of a newly expanded pack.
export function retainAdapterSelection(args, state, profiles, manifest) {
  if (state?.install_status !== "installed") return;
  // Selecting another set of skills does not re-enable prompts, hooks or runtime.
  const options = state.projection_plan?.plan_shaping_options;
  if (options?.skip_hooks) args.skipHooks = true;
  if (options?.skip_runtime) args.skipRuntime = true;
  if (options?.skip_prompts) args.skipPrompts = true;
  if (options?.skip_command) args.skipCommand = true;
  if (args.explicitProfile || args.skills !== null) return;
  const profile = Object.hasOwn(profiles, state.selected_profile) && profiles[state.selected_profile];
  if (!profile || !Array.isArray(state.selected_skills)) {
    throw new Error("Cannot determine the previous selection. Choose --profile or an explicit closed --skills list.");
  }
  args.profile = state.selected_profile;
  const seed = profile.projectionPack ? manifest.projection_packs[profile.projectionPack].skills : profile.skills ?? manifest.skills;
  if (state.selection_mode === "custom" || seed.some(skill => !state.selected_skills.includes(skill))) {
    args.skills = state.selected_skills;
  }
}

// Describe optional routes only after dependency closure. A daily override
// can add individual capabilities without adopting the organizational pack.
export function optionalRoutingFixtures(manifest, selectedSkills, fixtures, profileName, reviewRegistry) {
  const routes = manifest.routing.default_routes
    .filter(route => route.optional_delivery && !fixtures.some(fixture => fixture.id === route.id))
    .map(({ id, primary, signals }) => ({ id, signal: signals[0], router: "skill-router", selectedRoute: primary }));
  if (profileName === "daily") {
    // Preserve the original fixture IDs. Only outcome describes availability.
    routes.push(
      { id: "daily_knowledge_capability_missing", signal: "Explicit knowledge promotion", router: "skill-router", selectedRoute: "review-finding-compiler" },
      { id: "daily_adoption_capability_missing", signal: "Adoption request", router: "operating-mode-router", selectedRoute: "project-adoption-pack-generation" },
      { id: "daily_observability_capability_missing", signal: "Observability request", router: "operating-mode-router", selectedRoute: "skill-effectiveness-evaluation" },
    );
  }
  // Missing review gates need a verified provider, never a change to closure.
  if (selectedSkills.includes("review-router")) {
    for (const gate of reviewRegistry.signal_selected_gates) {
      if (selectedSkills.includes(gate)) continue;
      routes.push({ id: "review_gate_" + gate, signal: "Required by observed review signals", router: "review-router", selectedRoute: gate });
    }
  }
  // A strict pack that drops another selected skill cannot be applied as an upgrade.
  const packs = manifest.projection_packs;
  const candidates = [
    ["daily", packs.daily_delivery.skills],
    [manifest.routing.adapter_capability_gate.daily_upgrade_profile, packs.organizational_intelligence.skills],
  ].filter(([, skills]) => selectedSkills.every(skill => skills.includes(skill)));
  return routes.filter(route => selectedSkills.includes(route.router)).map(route => {
    const available = selectedSkills.includes(route.selectedRoute);
    const provider = candidates.find(([, skills]) => skills.includes(route.selectedRoute))?.[0] ?? null;
    return {
      ...route,
      outcome: available ? "available" : "capability_missing",
      recommendedProfile: available ? null : provider,
      requiredSkills: available ? [route.selectedRoute] : [],
    };
  });
}

export function coreImmutableAssetKind(asset) {
  if (CORE_IMMUTABLE_CONTRACT_ASSETS.includes(asset)) return "immutable_contract";
  if (CORE_IMMUTABLE_RUNTIME_ASSETS.includes(asset)) return "immutable_runtime";
  return null;
}

export function hashText(text) {
  return createHash("sha256").update(text).digest("hex");
}

function stableCanonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableCanonicalJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableCanonicalJson(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

export function canonicalValueDigest(value) {
  return `sha256:${hashText(stableCanonicalJson(value ?? null))}`;
}

export function canonicalPathSetDigest(repoRoot, paths) {
  const hash = createHash("sha256");
  for (const path of [...new Set(paths)].sort()) {
    const bytes = readFileSync(resolve(repoRoot, path));
    hash.update(Buffer.from(path, "utf8"));
    hash.update(Buffer.from([0]));
    hash.update(Buffer.from(String(bytes.length), "utf8"));
    hash.update(Buffer.from([0]));
    hash.update(bytes);
    hash.update(Buffer.from([0]));
  }
  return `sha256:${hash.digest("hex")}`;
}

export function rendererInputsWithDigests(repoRoot, inputs) {
  return Object.fromEntries(Object.entries(inputs).map(([group, records]) => [group, records.map((record) => ({
    ...record,
    digest: `sha256:${hashText(readFileSync(resolve(repoRoot, record.path)))}`,
  }))]));
}

export function buildProjectionPlanProvenance({ repoRoot, rendererId, rendererVersion, rendererProfile, planShapingOptions, rendererInputs, projectedManagedAssets }) {
  const inputsWithDigests = rendererInputsWithDigests(repoRoot, rendererInputs);
  const record = {
    renderer_id: rendererId,
    renderer_version: rendererVersion,
    renderer_profile: rendererProfile,
    plan_shaping_options: planShapingOptions,
    canonical_source_digest: canonicalPathSetDigest(repoRoot, inputsWithDigests.canonical.map((input) => input.path)),
    renderer_inputs: inputsWithDigests,
    projected_managed_assets: projectedManagedAssets,
  };
  return {
    ...record,
    renderer_inputs_digest: canonicalValueDigest(inputsWithDigests),
    managed_inventory_digest: canonicalValueDigest(projectedManagedAssets),
    fingerprint: canonicalValueDigest({
      canonical_source_digest: record.canonical_source_digest,
      renderer_id: rendererId,
      renderer_version: rendererVersion,
      renderer_profile: rendererProfile,
      plan_shaping_options: planShapingOptions,
      renderer_inputs_digest: canonicalValueDigest(inputsWithDigests),
      managed_inventory_digest: canonicalValueDigest(projectedManagedAssets),
    }),
  };
}

export function buildAppliedProvenance({ cliOptions, sourceRevision, previousManagedState, managedPartialFiles, targetPartialFileState }) {
  const digest = canonicalValueDigest;
  const previousManagedStateForDigest = previousManagedState && typeof previousManagedState === "object"
    ? Object.fromEntries(Object.entries(stripRollbackState(previousManagedState)).filter(([key]) => !["applied_provenance", "last_applied_provenance", "last_changed_provenance"].includes(key)))
    : null;
  const record = {
    cli_options: cliOptions,
    source_revision: sourceRevision,
    previous_managed_state_digest: digest(previousManagedStateForDigest),
    partial_file_managed_subset_digest: digest(managedPartialFiles ?? {}),
    target_partial_file_state_digest: digest(targetPartialFileState ?? {}),
  };
  return { ...record, fingerprint: digest(record) };
}

export function readText(path) {
  return readFileSync(path, "utf8");
}

export function readJson(path) {
  return JSON.parse(readText(path));
}

export function readJsonIfExists(path) {
  if (!existsSync(path)) {
    return null;
  }
  return readJson(path);
}

export function buildGitDir(repoRoot) {
  const gitPath = resolve(repoRoot, ".git");
  if (!existsSync(gitPath)) {
    return null;
  }
  const stat = statSync(gitPath);
  if (stat.isDirectory()) {
    return gitPath;
  }
  if (stat.isFile()) {
    const text = readText(gitPath).trim();
    const match = text.match(/^gitdir:\s*(.+)$/);
    if (match) {
      return resolve(repoRoot, match[1]);
    }
  }
  return null;
}

// Git remains a supported development source. Sealed filesystem releases use
// their verified content identity, never an invented Git commit.
export function readSourceRevision(repoRoot) {
  return readInstructionSourceSnapshot(repoRoot)?.revision ?? readGitRevision(repoRoot);
}

export function readGitRevision(repoRoot) {
  const gitDir = buildGitDir(repoRoot);
  if (!gitDir) {
    return null;
  }
  const headPath = resolve(gitDir, "HEAD");
  if (!existsSync(headPath)) {
    return null;
  }
  const head = readText(headPath).trim();
  if (/^[a-f0-9]{40}$/i.test(head)) {
    return head;
  }
  const refMatch = head.match(/^ref:\s*(.+)$/);
  if (!refMatch) {
    return null;
  }
  const ref = refMatch[1];
  const commonDirPath = resolve(gitDir, "commondir");
  const commonDir = existsSync(commonDirPath)
    ? resolve(gitDir, readText(commonDirPath).trim())
    : gitDir;
  for (const refRoot of [...new Set([gitDir, commonDir])]) {
    const refPath = resolve(refRoot, ref);
    if (existsSync(refPath)) {
      return readText(refPath).trim() || null;
    }
  }
  for (const refRoot of [...new Set([gitDir, commonDir])]) {
    const packedRefsPath = resolve(refRoot, "packed-refs");
    if (!existsSync(packedRefsPath)) continue;
    for (const line of readText(packedRefsPath).split(/\r?\n/)) {
      if (line.startsWith("#") || line.startsWith("^")) continue;
      const [hash, packedRef] = line.split(" ");
      if (packedRef === ref) return hash;
    }
  }
  return null;
}

export function createManagedFileRecord({ kind, content, ...extra }) {
  const sha256 = hashText(content);
  return { kind, ...extra, sha256, canonical_sha256: sha256 };
}

export function createManagedBlockRecord({ path, marker, content }) {
  const sha256 = hashText(content);
  return { path, marker, sha256, canonical_sha256: sha256 };
}

export function stripRollbackState(state) {
  if (!state || typeof state !== "object") {
    return null;
  }
  const { previous_successful_state, rollback, ...rest } = state;
  return rest;
}

// A detached record is historical. A matching file created afterwards belongs
// to the project, including when a different profile would have kept it stale.
export function owningInstallation(state) {
  return state?.install_status === "detached" ? null : state;
}

export function buildLifecycleState({
  manifest,
  repoRoot,
  adapterName,
  adapterVersion = 1,
  selectedProfile = null,
  target,
  installedSkills,
  selectedSkills,
  managedFiles,
  managedPartialFiles = {},
  managedBlocks = {},
  managedHooks = [],
  rollback = { files: {}, blocks: {} },
  previousState = null,
  hasMutations = false,
  extra = {},
}) {
  const previousSuccessfulState =
    previousState?.install_status === "installed"
      ? stripRollbackState(previousState)
      : previousState?.previous_successful_state ?? null;

  const filesystemRevision = readInstructionSourceSnapshot(repoRoot)?.revision;
  const state = {
    ...extra,
    schema_version: LIFECYCLE_SCHEMA_VERSION,
    installer: adapterName,
    adapter: {
      name: adapterName,
      version: adapterVersion,
    },
    source: {
      name: manifest?.name ?? "agent-spectrum-kernel",
      version: manifest?.version ?? null,
      git_revision: readGitRevision(repoRoot),
      ...(filesystemRevision ? { filesystem_revision: filesystemRevision } : {}),
    },
    selected_profile: selectedProfile,
    installed_skills: installedSkills,
    selected_skills: selectedSkills,
    install_status: "installed",
    previous_successful_state: previousSuccessfulState,
    target,
    managed_files: managedFiles,
    managed_partial_files: managedPartialFiles,
    managed_blocks: managedBlocks,
    managed_hooks: managedHooks,
    rollback,
  };
  if (!hasMutations && previousState?.schema_version === LIFECYCLE_SCHEMA_VERSION && comparableState(previousState) === comparableState(state)) {
    const provenanceFields = ["applied_provenance", "last_applied_provenance", "last_changed_provenance", "projection_plan", "actual_installed_inventory"];
    const provenanceChanged = provenanceFields.some((field) => stableCanonicalJson(previousState?.[field] ?? null) !== stableCanonicalJson(state?.[field] ?? null));
    if (!provenanceChanged) return previousState;
    return Object.fromEntries(Object.entries({ ...previousState, ...Object.fromEntries(provenanceFields.map((field) => [field, state[field]])) }).filter(([, value]) => value !== undefined));
  }
  return state;
}

function comparableState(state) {
  const { previous_successful_state, rollback, applied_provenance, last_applied_provenance, last_changed_provenance, projection_plan, actual_installed_inventory, ...rest } = state ?? {};
  return JSON.stringify(rest);
}

export function buildAgentsBlock(content) {
  return [
    MANAGED_START,
    "<!-- Source: Agent Spectrum Kernel. Managed by Agent Spectrum Kernel installers; edits inside this block will be overwritten. -->",
    content.trimEnd(),
    MANAGED_END,
    "",
  ].join("\n");
}

export function extractManagedBlock(text) {
  const start = text.indexOf(MANAGED_START);
  const end = text.indexOf(MANAGED_END);
  if ((start === -1) !== (end === -1) || (start !== -1 && end < start)) {
    throw new Error("AGENTS.md contains an incomplete agent-spectrum-kernel managed block");
  }
  if (start === -1) {
    return null;
  }
  return {
    start,
    end: end + MANAGED_END.length,
    content: text.slice(start, end + MANAGED_END.length),
  };
}

export function replaceOrAppendManagedBlock(existing, block, allowAppend) {
  const current = extractManagedBlock(existing);
  if (current) {
    // The surrounding bytes belong to the project, including whitespace.
    // The generated block has a terminal newline; the existing suffix owns it on refresh.
    return existing.slice(0, current.start) + block.trimEnd() + existing.slice(current.end);
  }
  if (!allowAppend) {
    throw new Error("AGENTS.md already exists. Re-run with --merge-agents to add/update the managed block.");
  }
  return `${existing.trimEnd()}\n\n${block}`;
}

export function removeManagedBlock(existing) {
  const current = extractManagedBlock(existing);
  if (!current) {
    return existing;
  }
  const before = existing.slice(0, current.start).replace(/[ \t]*$/u, "");
  const after = existing.slice(current.end).replace(/^\s*\n?/u, "");
  if (before && after) {
    return `${before}\n\n${after}`;
  }
  return `${before}${after ? `${before ? "\n" : ""}${after}` : ""}`;
}

function previousManagedRecord(previousState, relativePath) {
  const record = previousState?.managed_files?.[relativePath];
  if (!record || typeof record.sha256 !== "string") {
    return null;
  }
  return record;
}

function previousManagedBlock(previousState, blockKey) {
  const record = previousState?.managed_blocks?.[blockKey];
  if (!record || typeof record.sha256 !== "string") {
    return null;
  }
  return record;
}

function previousManagedPartialRecord(previousState, relativePath) {
  const record = previousState?.managed_partial_files?.[relativePath];
  if (!record || typeof record.sha256 !== "string") {
    return null;
  }
  return record;
}

export function createRollbackSnapshot() {
  return { files: {}, blocks: {}, hooks: {} };
}

export function captureRollbackFile(rollback, target, relativePath) {
  if (Object.hasOwn(rollback.files, relativePath)) {
    return;
  }
  const destination = resolve(target, relativePath);
  rollback.files[relativePath] = existsSync(destination)
    ? { content: readText(destination), sha256: hashText(readText(destination)) }
    : { content: null, sha256: null };
}

export function captureRollbackBlock(rollback, target, relativePath, blockKey) {
  if (Object.hasOwn(rollback.blocks, blockKey)) {
    return;
  }
  const destination = resolve(target, relativePath);
  if (!existsSync(destination)) {
    rollback.blocks[blockKey] = { path: relativePath, content: null, sha256: null };
    return;
  }
  const block = extractManagedBlock(readText(destination));
  rollback.blocks[blockKey] = block
    ? { path: relativePath, content: block.content, sha256: hashText(block.content) }
    : { path: relativePath, content: null, sha256: null };
}

export function assertManagedWriteSafe({ target, relativePath, content, previousState, force = false, allowUnmanaged = false, requireOwnership = false }) {
  const destination = resolve(target, relativePath);
  if (!existsSync(destination)) {
    return;
  }
  const current = readText(destination);
  const currentHash = hashText(current);
  const newHash = hashText(content);
  const record = previousManagedRecord(owningInstallation(previousState), relativePath);
  if (currentHash === newHash) {
    // Recording an unchanged file as managed also grants permission to delete it.
    if (requireOwnership && !record && !allowUnmanaged && !force) {
      throw new Error(`unmanaged target file matches the incoming content: ${relativePath}. Refusing to take ownership because detach would remove it.`);
    }
    return;
  }
  if (!record) {
    if (!allowUnmanaged && !force) {
      throw new Error(`unmanaged target file would be overwritten: ${relativePath}. Use --force to overwrite.`);
    }
    return;
  }
  if (currentHash !== record.sha256 && !force) {
    throw new Error(`managed file conflict: ${relativePath} was modified locally. Use --force to overwrite.`);
  }
}

export function assertManagedDeleteSafe({ target, relativePath, previousState, force = false }) {
  const destination = resolve(target, relativePath);
  if (!existsSync(destination)) {
    return;
  }
  const record = previousManagedRecord(previousState, relativePath);
  if (!record) {
    if (!force) {
      throw new Error(`missing managed file record; refusing to delete: ${relativePath}`);
    }
    return;
  }
  const currentHash = hashText(readText(destination));
  if (currentHash !== record.sha256 && !force) {
    throw new Error(`modified managed file; refusing to prune/delete: ${relativePath}. Use --force to overwrite.`);
  }
}

export function assertManagedBlockSafe({ target, relativePath, blockKey, previousState, force = false }) {
  const destination = resolve(target, relativePath);
  if (!existsSync(destination)) {
    return;
  }
  const block = extractManagedBlock(readText(destination));
  if (!block) {
    return;
  }
  const record = previousManagedBlock(previousState, blockKey);
  if (!record) {
    const fileRecord = previousManagedRecord(previousState, relativePath);
    if (fileRecord) {
      const currentHash = hashText(readText(destination));
      if (currentHash === fileRecord.sha256 || force) {
        return;
      }
      throw new Error(`managed block conflict: ${relativePath} was modified locally. Use --force to overwrite.`);
    }
    if (!force) {
      throw new Error(`managed block record is missing; refusing to update: ${relativePath}. Use --force to overwrite.`);
    }
    return;
  }
  const currentHash = hashText(block.content);
  if (currentHash !== record.sha256 && !force) {
    throw new Error(`managed block conflict: ${relativePath} was modified locally. Use --force to overwrite.`);
  }
}

export function planWriteManaged(operations, { target, relativePath, content, reason, previousState, force = false, rollback, allowUnmanaged = false, requireOwnership = false }) {
  assertManagedWriteSafe({ target, relativePath, content, previousState, force, allowUnmanaged, requireOwnership });
  if (rollback) {
    captureRollbackFile(rollback, target, relativePath);
  }
  const destination = resolve(target, relativePath);
  const existing = existsSync(destination) ? readText(destination) : null;
  operations.push({ kind: "write", destination, relativePath, content, reason, unchanged: existing === content });
}

export function planWriteManagedBlock(operations, { target, relativePath, blockKey, content, reason, previousState, force = false, rollback }) {
  assertManagedBlockSafe({ target, relativePath, blockKey, previousState, force });
  if (rollback) {
    captureRollbackBlock(rollback, target, relativePath, blockKey);
  }
  const destination = resolve(target, relativePath);
  const existing = existsSync(destination) ? readText(destination) : null;
  operations.push({ kind: "write", destination, relativePath, content, reason, unchanged: existing === content });
}

export function planDeleteManaged(operations, { target, relativePath, reason, previousState, force = false, rollback }) {
  assertManagedDeleteSafe({ target, relativePath, previousState, force });
  if (rollback) {
    captureRollbackFile(rollback, target, relativePath);
  }
  const destination = resolve(target, relativePath);
  operations.push({ kind: "delete_file", destination, relativePath, reason, unchanged: !existsSync(destination) });
}

export function planRemoveEmptyDirectory(operations, target, relativePath, reason) {
  operations.push({ kind: "remove_empty_dir", destination: resolve(target, relativePath), relativePath, reason, unchanged: false });
}

export function planRemoveManagedBlock(operations, { target, relativePath, blockKey, reason, previousState, force = false, rollback }) {
  assertManagedBlockSafe({ target, relativePath, blockKey, previousState, force });
  if (rollback) {
    captureRollbackBlock(rollback, target, relativePath, blockKey);
  }
  const destination = resolve(target, relativePath);
  if (!existsSync(destination)) {
    return;
  }
  const content = removeManagedBlock(readText(destination));
  operations.push({ kind: "write", destination, relativePath, content, reason, unchanged: false });
}

export function stateInProgressPath(statePath) {
  return `${statePath}.in-progress.json`;
}

export function applyOperations(operations, dryRun) {
  if (dryRun) {
    return;
  }
  for (const operation of operations) {
    if (operation.kind === "write") {
      mkdirSync(dirname(operation.destination), { recursive: true });
      writeFileSync(operation.destination, operation.content);
    } else if (operation.kind === "delete_file") {
      if (existsSync(operation.destination)) {
        unlinkSync(operation.destination);
      }
    } else if (operation.kind === "remove_empty_dir") {
      if (existsSync(operation.destination) && statSync(operation.destination).isDirectory() && readdirSync(operation.destination).length === 0) {
        rmdirSync(operation.destination);
      }
    } else if (operation.kind === "mkdir") {
      mkdirSync(operation.destination, { recursive: true });
    }
  }
}

export function applyLifecyclePlan({ target, statePath, operations, state, dryRun }) {
  if (dryRun) {
    return;
  }
  const absoluteStatePath = resolve(target, statePath);
  const markerPath = stateInProgressPath(absoluteStatePath);
  mkdirSync(dirname(absoluteStatePath), { recursive: true });
  writeFileSync(
    markerPath,
    `${JSON.stringify({
      install_status: "in_progress",
      state_path: statePath,
      started_at: new Date().toISOString(),
      pending_state: state,
      operations: operations.map(({ kind, relativePath, reason }) => ({ kind, relative_path: relativePath, reason })),
    }, null, 2)}\n`,
  );
  try {
    applyOperations(operations, false);
    writeFileSync(absoluteStatePath, `${JSON.stringify(state, null, 2)}\n`);
    if (existsSync(markerPath)) {
      unlinkSync(markerPath);
    }
  } catch (error) {
    throw error;
  }
}

export function printOperations(target, operations) {
  for (const operation of operations) {
    const marker = operation.reason === "initialize_project_state"
      ? "initialize"
      : operation.reason === "preserve_project_state"
        ? "preserve"
      : operation.reason?.startsWith("claude_")
        ? "refresh"
        : operation.kind === "delete_file"
          ? "delete"
          : operation.kind === "remove_empty_dir"
            ? "rmdir-if-empty"
            : operation.kind === "mkdir"
              ? "mkdir"
              : operation.unchanged
                ? "unchanged"
                : "write";
    console.log(`- ${marker}: ${relative(target, operation.destination)} (${operation.reason})`);
  }
}

export function rollbackLifecycleState({ target, statePath, dryRun = false, force = false, extendOperations = null, preserve = [] }) {
  const absoluteStatePath = resolve(target, statePath);
  const markerPath = stateInProgressPath(absoluteStatePath);
  const pending = readJsonIfExists(markerPath);
  const state = pending?.pending_state ?? readJsonIfExists(absoluteStatePath);
  if (!state) {
    throw new Error(`install state is missing: ${statePath}`);
  }
  const rollback = state.rollback;
  if (!rollback || (!rollback.files && !rollback.blocks)) {
    throw new Error(`rollback snapshot is missing: ${statePath}`);
  }
  const operations = [];
  const preserveSet = new Set(preserve);
  for (const [relativePath, snapshot] of Object.entries(rollback.files ?? {})) {
    if (preserveSet.has(relativePath)) {
      continue;
    }
    if (state.managed_partial_files?.[relativePath]?.kind === "claude_settings") {
      continue;
    }
    const destination = resolve(target, relativePath);
    const currentHash = existsSync(destination) ? hashText(readText(destination)) : null;
    const managedHash = state.managed_files?.[relativePath]?.sha256 ?? previousManagedPartialRecord(state, relativePath)?.sha256 ?? null;
    const rollbackHash = snapshot.sha256 ?? null;
    if (currentHash === rollbackHash) {
      continue;
    }
    if (!force && currentHash !== managedHash) {
      throw new Error(`rollback conflict: ${relativePath} does not match the pending managed or rollback snapshot. Use --force to overwrite.`);
    }
    const partialRecord = previousManagedPartialRecord(state, relativePath);
    if (!force && partialRecord && existsSync(destination)) {
      if (currentHash !== partialRecord.sha256) {
        throw new Error(`managed partial file conflict: ${relativePath} was modified locally. Use --force to overwrite.`);
      }
    }
    if (snapshot.content === null) {
      operations.push({ kind: "delete_file", destination: resolve(target, relativePath), relativePath, reason: "rollback:remove-new-file", unchanged: !existsSync(resolve(target, relativePath)) });
    } else {
      operations.push({ kind: "write", destination: resolve(target, relativePath), relativePath, content: snapshot.content, reason: "rollback:restore-file", unchanged: existsSync(resolve(target, relativePath)) && readText(resolve(target, relativePath)) === snapshot.content });
    }
  }
  for (const [blockKey, snapshot] of Object.entries(rollback.blocks ?? {})) {
    const destination = resolve(target, snapshot.path);
    if (!existsSync(destination)) {
      continue;
    }
    const currentBlock = extractManagedBlock(readText(destination));
    const currentHash = currentBlock ? hashText(currentBlock.content) : null;
    const managedHash = state.managed_blocks?.[blockKey]?.sha256 ?? null;
    if (currentHash === snapshot.sha256) {
      continue;
    }
    if (!force && currentHash !== managedHash) {
      throw new Error(`rollback block conflict: ${snapshot.path} does not match the pending managed or rollback snapshot. Use --force to overwrite.`);
    }
    const existing = readText(destination);
    const content = snapshot.content === null ? removeManagedBlock(existing) : replaceOrAppendManagedBlock(existing, `${snapshot.content}\n`, true);
    operations.push({ kind: "write", destination, relativePath: snapshot.path, content, reason: `rollback:restore-block:${blockKey}`, unchanged: existing === content });
  }
  if (extendOperations) {
    extendOperations({ state, operations });
  }
  if (!dryRun) {
    applyOperations(operations, false);
    if (state.previous_successful_state) {
      writeFileSync(absoluteStatePath, `${JSON.stringify({ ...state.previous_successful_state, install_status: "installed" }, null, 2)}\n`);
    } else if (existsSync(absoluteStatePath)) {
      unlinkSync(absoluteStatePath);
    }
    const markerPath = stateInProgressPath(absoluteStatePath);
    if (existsSync(markerPath)) {
      unlinkSync(markerPath);
    }
  }
  return operations;
}

export function detachLifecycleState({ target, statePath, dryRun = false, force = false, preserve = [] }) {
  const absoluteStatePath = resolve(target, statePath);
  const state = readJsonIfExists(absoluteStatePath);
  if (!state) {
    throw new Error(`install state is missing: ${statePath}`);
  }
  if (!owningInstallation(state)) return [];
  const preserveSet = new Set(preserve);
  const operations = [];
  for (const relativePath of Object.keys(state.managed_files ?? {}).sort()) {
    if (preserveSet.has(relativePath)) {
      continue;
    }
    planDeleteManaged(operations, { target, relativePath, reason: "detach:remove-managed-file", previousState: state, force });
  }
  for (const [blockKey, block] of Object.entries(state.managed_blocks ?? {})) {
    planRemoveManagedBlock(operations, { target, relativePath: block.path, blockKey, reason: "detach:remove-managed-block", previousState: state, force });
  }
  if (!dryRun) {
    applyOperations(operations, false);
    writeFileSync(absoluteStatePath, `${JSON.stringify({ ...stripRollbackState(state), install_status: "detached", detached_at: new Date().toISOString() }, null, 2)}\n`);
    const markerPath = stateInProgressPath(absoluteStatePath);
    if (existsSync(markerPath)) {
      unlinkSync(markerPath);
    }
  }
  return operations;
}
