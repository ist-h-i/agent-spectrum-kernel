#!/usr/bin/env node
import { prepareReviewResult, reportedReviewResults } from "./ask-sensors.mjs";
import { createHash, randomUUID } from "node:crypto";
import { closeSync, fstatSync, openSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ASK_SHARED_MODULE_PATH, CODEX_PROMPT_CONTRACTS, deriveReviewSignalGateRoute, inspectCodexDiscoverySkillAssets, inspectCodexProjectionCanonicalInputs, inspectCodexPromptContractBindings, parseCodexCompactProfileHeader, readReviewSignalGateMap } from "./ask-shared.mjs";
import { mapCodexRunnerResult } from "./adapter-runtime-event.mjs";
import { RISK_CODEX_POLICY_ARGS, canonicalRiskDigest, createRiskApprovalRequest, materializeRiskExecutionEnvironment, readRiskAction, resolveRiskCodexExecutor, resolveRiskExecutionEnvironment, riskCodexRuntimePolicy, verifyRiskApproval, verifyRiskCodexExecutor } from "./codex-risk-approval.mjs";
import { assertRiskIsolationProvider, auditRiskWorkspace, createRiskWorkspace, disposeRiskWorkspace, beginRiskWorkspacePromotion, runInRiskWorkspace } from "./codex-risk-workspace.mjs";
import { buildExecutionEnvelopeRecord, hasExecutionEnvelopeMarker, inspectExecutionEnvelopeRecordEmission, isMarkdownFenceClosing, markdownFenceOpening, renderExecutionEnvelopeProjection, selectExecutionEnvelopeEmission, validateExecutionEnvelope, validateExecutionEnvelopeRecord, validateJsonSchema } from "./execution-envelope.mjs";
import { resolveGitDirectory, resolveObservabilityPath } from "./observability-paths.mjs";

const CODEX_STATE_PATH = ".agent-spectrum-kernel/codex-install-state.json";
const DEFAULT_OUTPUT = ".agents/runs/codex-last-output.md";
const SENSOR_STATUS_PATTERN = /^ASK sensors:\s+(\w+)/m;
const RUNNING_RUNNER_PATH = realpathSync(fileURLToPath(import.meta.url));
const MANAGED_CODEX_RUNTIME_FILES = [
  "codex-exec-runner.mjs",
  "ask-sensors.mjs",
  "ask-shared.mjs",
  "execution-envelope.mjs",
  "adapter-runtime-event.mjs",
  "codex-metrics-collector.mjs",
  "ai-metrics-record.mjs",
  "ai-metrics-summarize.mjs",
  "codex-risk-approval.mjs",
  "codex-risk-workspace.mjs",
  "observability-paths.mjs",
  "execution-envelope.schema.json",
  "execution-envelope-record.schema.json",
  "codex-runner-result.schema.json",
  "codex-review-result.schema.json",
  "metrics-event.schema.json",
  "adapter-runtime-event.schema.json",
  "codex-risk-action.schema.json",
  "codex-risk-approval-request.schema.json",
  "codex-risk-approval.schema.json",
];

function hashText(value) { return createHash("sha256").update(value).digest("hex"); }

/** One explicit session request; configuration/authentication remain owned by Codex. */
export async function executeCodexSession({ executable, argv, cwd, input, timeoutMs, signal, onSpawn, onOutput, onStdinReady, syntheticFullInput = false, retainOutput = true, env, terminationScope = "process_group" }, spawnProcess = spawn,
  { now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout, platform = process.platform, signalProcess = process.kill } = {}) {
  if (typeof executable !== "string" || !executable || executable.includes("\0")
    || !Array.isArray(argv) || argv.some(value => typeof value !== "string" || value.includes("\0"))
    || typeof cwd !== "string" || !cwd || cwd.includes("\0")
    || !(typeof input === "string" || Buffer.isBuffer(input))
    || (env !== undefined && (!env || typeof env !== "object" || Array.isArray(env) || Object.values(env).some(value => typeof value !== "string" || value.includes("\0"))))
    || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647
    || (signal !== undefined && (!signal || typeof signal.aborted !== "boolean" || typeof signal.addEventListener !== "function" || typeof signal.removeEventListener !== "function"))
    || !["process_group", "direct_child"].includes(terminationScope)
    || typeof syntheticFullInput !== "boolean"
    || (syntheticFullInput && (spawnProcess === spawn || terminationScope !== "direct_child" || !onStdinReady || retainOutput))
    || (onSpawn !== undefined && typeof onSpawn !== "function") || (onOutput !== undefined && typeof onOutput !== "function")
    || (onStdinReady !== undefined && (typeof onStdinReady !== "function" || Buffer.byteLength(input) !== 0)) || typeof retainOutput !== "boolean" || typeof spawnProcess !== "function") {
    throw new Error("a bounded Codex session request requires executable, argv, cwd, input and timeoutMs");
  }
  const directChild = terminationScope === "direct_child", started = now();
  const result = { launchRequested: true, spawnObserved: false, pid: null, exitCode: null, signal: null,
    error: null, timedOut: false, interrupted: false, outputLimited: false, cleanupError: null,
    stdout: Buffer.alloc(0), stderr: Buffer.alloc(0), durationMs: 0 };
  const errorRecord = error => ({ code: typeof error?.code === "string" ? error.code : "RUNNER_ERROR", message: String(error?.message ?? error) });
  if (signal?.aborted) {
    return { ...result, interrupted: true, error: { code: "ABORT_ERR", message: "session interrupted before spawn" }, durationMs: now() - started,
      ...(directChild ? { terminationConfirmed: true } : {}) };
  }
  return await new Promise(resolveResult => {
    const stdout = [], stderr = [];
    const limit = 10 * 1024 * 1024;
    let stdoutBytes = 0, stderrBytes = 0, child, deadline, escalation, shutdownDeadline, terminatingAt = null, finishing = false, rootExited = false, escalated = false, cleanupFailure = null, observerFailed = false;
    const groupPresent = () => {
      if (directChild || platform === "win32" || !Number.isInteger(child?.pid) || child.pid < 1) return false;
      try { signalProcess(-child.pid, 0); return true; }
      catch (error) {
        if (error.code === "ESRCH") return false;
        cleanupFailure ??= errorRecord(error);
        return true;
      }
    };
    const killTree = killSignal => {
      try {
        if (directChild) {
          if (!finishing && result.spawnObserved && !rootExited && child.exitCode == null && child.signalCode == null) {
            if (!child.kill(killSignal)) cleanupFailure ??= { code: "CHILD_SIGNAL_FAILED", message: "direct child signal was not delivered" };
          }
        }
        else if (platform !== "win32" && Number.isInteger(child?.pid) && child.pid > 0) signalProcess(-child.pid, killSignal);
        else if (!rootExited) child?.kill(killSignal);
      } catch (error) {
        if (error.code !== "ESRCH") cleanupFailure ??= errorRecord(error);
      }
    };
    const escalate = () => { if (!escalated) { escalated = true; killTree("SIGKILL"); } };
    const terminate = () => {
      if (directChild && finishing) return;
      if (terminatingAt !== null) return;
      terminatingAt = now();
      killTree("SIGTERM");
      escalation = setTimer(escalate, 1000);
      shutdownDeadline = setTimer(() => {
        if (finishing) return;
        result.cleanupError = cleanupFailure ?? { code: "PROCESS_DID_NOT_CLOSE", message: "session did not close after termination; process state requires attention" };
        void finish(result.exitCode, result.signal, true);
      }, 2000);
    };
    const interrupt = () => {
      if (directChild && finishing) return;
      result.interrupted = true;
      result.error ??= { code: "ABORT_ERR", message: "session interrupted" };
      terminate();
    };
    // Optional programmatic protocol input; ordinary sessions still end their
    // fixed stdin once. The channel expires with this owned child's lifetime.
    // The synthetic Full replay includes the complete pinned asset inventory.
    // Catalog probes and ordinary protocol callers retain the 64 KiB limit.
    const protocolInputLimit = syntheticFullInput ? 128 * 1024 : 64 * 1024;
    let protocolInputBytes = 0, protocolInputClosed = false;
    const startInput = () => {
      if (!onStdinReady) {
        if (Buffer.byteLength(input) === 0) child.stdin.end(); else child.stdin.end(input);
        return;
      }
      const writable = () => {
        if (protocolInputClosed || finishing || rootExited || terminatingAt !== null) throw new Error("session protocol input is closed");
      };
      const observed = onStdinReady(Object.freeze({
        write(value) {
          writable();
          if (!(typeof value === "string" || Buffer.isBuffer(value)) || protocolInputBytes + Buffer.byteLength(value) > protocolInputLimit) throw new Error("session protocol input exceeded its bound");
          protocolInputBytes += Buffer.byteLength(value); return child.stdin.write(value);
        },
        end() { writable(); protocolInputClosed = true; child.stdin.end(); },
      }));
      if (observed && typeof observed.then === "function") {
        Promise.resolve(observed).catch(() => {});
        throw new Error("session stdin observer must be synchronous");
      }
    };
    const collect = (stream, chunk) => {
      if (directChild && finishing) return;
      const bytes = Buffer.from(chunk), used = stream === "stdout" ? stdoutBytes : stderrBytes;
      const accepted = bytes.subarray(0, Math.max(0, limit - used));
      if (accepted.length && retainOutput) (stream === "stdout" ? stdout : stderr).push(accepted);
      if (stream === "stdout") stdoutBytes += accepted.length;
      else stderrBytes += accepted.length;
      if (accepted.length && onOutput && !observerFailed) {
        try {
          // Observation cannot change the retained process bytes or create an
          // unbounded asynchronous queue. Consume a rejected async result before
          // refusing it so the observer cannot cause an unhandled rejection.
          const observed = onOutput({ stream, chunk: Buffer.from(accepted) });
          if (observed && typeof observed.then === "function") {
            Promise.resolve(observed).catch(() => {});
            throw new Error("session output observer must be synchronous");
          }
        } catch (error) { observerFailed = true; result.error ??= errorRecord(error); terminate(); }
      }
      if (accepted.length !== bytes.length) {
        result.outputLimited = true;
        result.error ??= { code: "ENOBUFS", message: "session stream exceeded 10 MiB" };
        terminate();
      }
    };
    const finish = async (exitCode, exitSignal, forced = false) => {
      if (finishing) return;
      finishing = true;
      clearTimer(deadline);
      clearTimer(shutdownDeadline);
      signal?.removeEventListener("abort", interrupt);
      result.exitCode = result.spawnObserved ? exitCode : null;
      result.signal = exitSignal;
      if (groupPresent()) {
        terminate();
        const remaining = Math.max(0, 1000 - (now() - terminatingAt));
        if (remaining) await new Promise(resolveWait => setTimer(resolveWait, remaining));
        if (groupPresent()) escalate();
        for (let index = 0; index < 100 && groupPresent(); index += 1) await new Promise(resolveWait => setTimer(resolveWait, 10));
        if (groupPresent()) result.cleanupError = cleanupFailure ?? { code: "PROCESS_GROUP_REMAINS", message: "session process group remains after termination" };
      }
      clearTimer(escalation);
      if (directChild) {
        result.terminationConfirmed = !forced && (!result.spawnObserved || rootExited || exitCode != null || exitSignal != null);
        result.cleanupError ??= cleanupFailure;
      }
      if (forced) { child.stdin.destroy(); child.stdout.destroy(); child.stderr.destroy(); child.unref(); }
      result.stdout = retainOutput ? Buffer.concat(stdout, stdoutBytes) : Buffer.alloc(0);
      result.stderr = retainOutput ? Buffer.concat(stderr, stderrBytes) : Buffer.alloc(0);
      result.durationMs = now() - started;
      resolveResult(result);
    };
    try {
      child = spawnProcess(executable, argv, { cwd, shell: false, detached: !directChild && platform !== "win32", stdio: ["pipe", "pipe", "pipe"], ...(env === undefined ? {} : { env }) });
    } catch (error) {
      result.error = errorRecord(error);
      result.durationMs = now() - started;
      if (directChild) result.terminationConfirmed = true; // spawn threw: no child was returned
      resolveResult(result);
      return;
    }
    child.stdout.on("data", chunk => collect("stdout", chunk));
    child.stderr.on("data", chunk => collect("stderr", chunk));
    for (const stream of [child.stdin, child.stdout, child.stderr]) stream.on("error", error => { result.error ??= errorRecord(error); terminate(); });
    child.once("error", error => { result.error ??= errorRecord(error); });
    child.once("spawn", () => {
      if (directChild && finishing) return;
      result.spawnObserved = true;
      result.pid = child.pid;
      if (directChild) {
        try {
          const observed = onSpawn?.({ pid: child.pid });
          if (observed && typeof observed.then === "function") {
            Promise.resolve(observed).catch(() => {});
            throw new Error("direct-child spawn observer must be synchronous");
          }
          if (!finishing && !rootExited && terminatingAt === null) {
            startInput();
          } else if (!finishing && terminatingAt !== null) killTree(escalated ? "SIGKILL" : "SIGTERM");
        } catch (error) { result.error ??= errorRecord(error); terminate(); }
        return;
      }
      Promise.resolve().then(() => onSpawn?.({ pid: child.pid })).then(() => {
        if (!finishing && terminatingAt === null) {
          // A receipt observer can outlive a fast verification child. An empty
          // chunk still performs a pipe write and can report EPIPE after exit;
          // no input means closing stdin without writing any chunk.
          startInput();
        }
      }).catch(error => { result.error ??= errorRecord(error); terminate(); });
    });
    child.once("exit", (exitCode, exitSignal) => {
      rootExited = true;
      result.exitCode = exitCode;
      result.signal = exitSignal;
      clearTimer(deadline);
      terminate();
    });
    child.once("close", (exitCode, exitSignal) => { void finish(exitCode, exitSignal); });
    signal?.addEventListener("abort", interrupt, { once: true });
    deadline = setTimer(() => {
      if (directChild && (finishing || rootExited)) return;
      result.timedOut = true;
      result.error ??= { code: "ETIMEDOUT", message: "session exceeded its time limit" };
      terminate();
    }, timeoutMs);
    if (signal?.aborted) interrupt();
  });
}

function resolveWithinTarget(target, value, label) {
  if (!value || value.includes("\0") || value.startsWith("/") || value.split(/[\\/]/).includes("..")) throw new Error(`${label} must be a relative path inside target`);
  const resolved = resolve(target, value);
  if (resolved !== target && !resolved.startsWith(`${target}/`)) throw new Error(`${label} escapes target`);
  let existingParent = resolved;
  while (!existsSync(existingParent)) {
    const parent = dirname(existingParent);
    if (parent === existingParent) throw new Error(`${label} has no existing parent inside target`);
    existingParent = parent;
  }
  const canonicalParent = realpathSync(existingParent);
  if (canonicalParent !== target && !canonicalParent.startsWith(`${target}/`)) throw new Error(`${label} escapes target through a symbolic link`);
  return resolved;
}

function applyReviewRoute(args, route, classified) {
  const profile = CODEX_PROMPT_CONTRACTS[args.prompt];
  args.observedSignals = route.observed_signals;
  args.additionalRequiredGates = route.additional_gates;
  args.reviewSignalsByGate = route.signals_by_gate;
  const finalGate = args.finalDecision ? [profile.conditionalGates.finalDecision] : [];
  args.requiredGates = [...profile.requiredGates, ...route.additional_gates, ...finalGate];
  args.gatesObserved = classified;
  args.gateEvidenceLevel = classified ? "runtime_detected" : "projected";
}

function parseArgs(argv) {
  const args = {
    target: process.cwd(),
    prompt: "skill-implement.md",
    mode: null,
    sandbox: null,
    output: DEFAULT_OUTPUT,
    codexBin: "codex",
    diffBase: "",
    explicitRequiredGates: [],
    observedSignals: [],
    gatesObserved: false,
    finalDecision: false,
    dryRun: false,
    diagnosticEnvelope: false,
    riskAction: null,
    riskApproval: null,
    riskApprovalSha256: null,
    json: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--target") {
      args.target = resolve(argv[++index]);
    } else if (arg === "--prompt") {
      args.prompt = argv[++index];
    } else if (arg === "--task-file") {
      if (args.taskFile || !argv[index + 1] || argv[index + 1].startsWith("--")) throw new Error("--task-file requires one file");
      args.taskFile = resolve(argv[++index]);
    } else if (arg === "--mode") {
      args.mode = argv[++index];
    } else if (arg === "--sandbox") {
      args.sandbox = argv[++index];
    } else if (arg === "--output") {
      args.output = argv[++index];
    } else if (arg === "--codex-bin") {
      args.codexBin = argv[++index];
    } else if (arg === "--diff-base") {
      args.diffBase = argv[++index];
    } else if (arg === "--required-gate") {
      args.explicitRequiredGates.push(argv[++index]);
    } else if (arg === "--observed-signal") {
      args.observedSignals.push(argv[++index]);
    } else if (arg === "--gates-observed") {
      args.gatesObserved = true;
    } else if (arg === "--final-decision") {
      args.finalDecision = true;
    } else if (arg === "--dry-run") {
      args.dryRun = true;
    } else if (arg === "--diagnostic-envelope") {
      args.diagnosticEnvelope = true;
    } else if (arg === "--risk-action") {
      args.riskAction = resolve(argv[++index]);
    } else if (arg === "--risk-approval") {
      args.riskApproval = resolve(argv[++index]);
    } else if (arg === "--risk-approval-sha256") {
      args.riskApprovalSha256 = argv[++index];
    } else if (arg === "--json") {
      args.json = true;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  const profile = CODEX_PROMPT_CONTRACTS[args.prompt];
  if (!profile) throw new Error(`prompt has no validated execution profile: ${args.prompt}`);
  if (args.mode && args.mode !== profile.mode) throw new Error(`prompt/mode mismatch: ${args.prompt} requires ${profile.mode}`);
  if (args.sandbox && args.sandbox !== profile.sandbox) throw new Error(`prompt/sandbox mismatch: ${args.prompt} requires ${profile.sandbox}`);
  if (args.explicitRequiredGates.some((gate) => typeof gate !== "string" || !/^[a-z0-9][a-z0-9-]*$/u.test(gate))) throw new Error("--required-gate must be a controlled identifier");
  if (args.explicitRequiredGates.includes("review-final-merge-gate")) throw new Error("use --final-decision instead of --required-gate review-final-merge-gate");
  args.mode = profile.mode;
  args.sandbox = profile.sandbox;
  if (args.finalDecision && args.mode !== "review") throw new Error("--final-decision requires the review entry");
  args.explicitRequiredGates = [...new Set(args.explicitRequiredGates)].sort();
  args.additionalRequiredGates = [];
  args.reviewSignalsByGate = {};
  if (args.mode === "review") {
    if (args.explicitRequiredGates.length > 0) throw new Error("review --required-gate is forbidden; pass exact --observed-signal values and let the canonical registry derive additional gates");
    if (args.gatesObserved && args.observedSignals.length > 0) throw new Error("--gates-observed means no additional review signal; do not combine it with --observed-signal");
    const route = deriveReviewSignalGateRoute(readReviewSignalGateMap(args.target), args.observedSignals);
    if (route.issues.length > 0) throw new Error(`review signal selection is invalid: ${route.issues.join(", ")}`);
    applyReviewRoute(args, route, args.gatesObserved || route.observed_signals.length > 0);
  } else {
    if (args.observedSignals.length > 0) throw new Error("--observed-signal requires the review entry");
    args.requiredGates = [...new Set([...(profile.requiredGates ?? []), ...args.explicitRequiredGates])].sort();
    args.gatesObserved = args.gatesObserved || args.explicitRequiredGates.length > 0;
    args.gateEvidenceLevel = args.explicitRequiredGates.length > 0 || args.gatesObserved
      ? "runtime_detected"
      : (profile.requiredGates ?? []).length > 0
        ? "projected"
        : "none";
  }
  const readOnlyReviewRiskEvaluation = args.mode === "review" && args.sandbox === "read-only";
  const riskActionRequired = args.requiredGates.includes("risk-gate") && !readOnlyReviewRiskEvaluation;
  if (riskActionRequired && !args.riskAction) throw new Error("non-review risk-gate requires --risk-action with a closed descriptor");
  if (riskActionRequired && args.sandbox !== "workspace-write") throw new Error("non-review risk-gated mutation requires the closed workspace-write sandbox");
  if (!riskActionRequired && (args.riskAction || args.riskApproval || args.riskApprovalSha256)) throw new Error("risk approval arguments require a non-review risk-gated action");
  if (Boolean(args.riskApproval) !== Boolean(args.riskApprovalSha256)) throw new Error("--risk-approval and --risk-approval-sha256 must be provided together");
  return args;
}

function printHelp() {
  console.log(`Usage: node scripts/codex-exec-runner.mjs [options]

Options:
  --target <path>       Repository root containing .agent-spectrum-kernel/codex-install-state.json.
  --prompt <file>       Installed .agents/prompts file name. Defaults to skill-implement.md.
  --mode <mode>         Must match the selected prompt's managed contract.
  --task-file <path>    UTF-8 task and limits. Pass text once, never as shell arguments or a stored prompt.
  --sandbox <mode>      Must match the entry. Investigation, review and handoff are read-only.
  --output <path>       Output file inside target. Defaults to .agents/runs/codex-last-output.md.
  --codex-bin <path>    Codex executable. Defaults to codex.
  --diff-base <rev>     Optional git diff range for review context, for example origin/main...HEAD.
  --required-gate <id>  Non-review task-specific required gate. Repeat for multiple gates.
  --observed-signal <id> Review only: exact controlled signal. Repeat as observed.
  --gates-observed      Record that classification ran and found no additional review signal/gate.
  --final-decision      Review only: request review-final-merge-gate after baseline and additional gates.
  --dry-run             Run preflight and print the codex command without invoking Codex.
  --diagnostic-envelope Explicitly serialize the validated record for route/debug diagnosis.
  --risk-action <path> Closed exact action descriptor required for a non-review risk-gate.
  --risk-approval <path> Approval JSON outside target for the exact generated request.
  --risk-approval-sha256 <hex> Caller-trusted lowercase SHA256 of the raw approval file.
  --json                Print machine-readable result JSON.

The runner is bounded: it runs preflight, assembles an installed prompt with
local repository context, invokes codex exec, captures final output, runs
ask-sensors, and reports an evidence level. ask-sensors is report-only and does
not prove business correctness.
`);
}

function preflight(args) {
  const failures = [];
  const warnings = [];
  const capabilityMissing = [];
  if (!existsSync(args.target)) {
    failures.push(`target is missing: ${args.target}`);
    return { failures, warnings, capabilityMissing, state: null, promptPath: null, compactProfile: null };
  }
  args.target = realpathSync(args.target);
  const statePath = resolve(args.target, CODEX_STATE_PATH);
  let state = null;
  let stateDigest = null;
  if (!existsSync(statePath)) {
    failures.push(`Codex install state is missing: ${CODEX_STATE_PATH}`);
  } else {
    try {
      const bytes = readFileSync(statePath);
      state = JSON.parse(bytes.toString("utf8"));
      stateDigest = hashText(bytes);
    } catch (error) {
      failures.push(`Codex install state is invalid: ${error.message}`);
    }
  }
  if (state?.install_status !== "installed") {
    failures.push(`Codex install status must be installed, received ${state?.install_status ?? "missing"}`);
  }
  if (state) {
    for (const finding of inspectCodexDiscoverySkillAssets(args.target, state)) {
      failures.push(`Codex discovery skill ${finding.status}: ${finding.path}`);
    }
  }
  if (args.prompt !== args.prompt.split(/[\\/]/).at(-1)) failures.push("prompt must be an installed prompt basename");
  let promptPath = null;
  try { promptPath = resolveWithinTarget(args.target, `.agents/prompts/${args.prompt}`, "prompt"); } catch (error) { failures.push(error.message); }
  if (!existsSync(promptPath)) {
    failures.push(`installed prompt is missing: .agents/prompts/${args.prompt}`);
  }
  if (state && Array.isArray(state.selected_prompts) && !state.selected_prompts.includes(args.prompt)) {
    failures.push(`prompt is not selected in Codex install state: ${args.prompt}`);
  }
  const promptRecord = state?.managed_files?.[`.agents/prompts/${args.prompt}`];
  if (!promptRecord || promptRecord.kind !== "codex_prompt" || !promptRecord.sha256) {
    failures.push(`selected prompt has no managed Codex prompt record: ${args.prompt}`);
  } else if (promptPath && existsSync(promptPath) && hashText(readFileSync(promptPath, "utf8")) !== promptRecord.sha256) {
    failures.push(`prompt hash does not match Codex install state: ${args.prompt}`);
  }
  for (const finding of inspectCodexPromptContractBindings(args.target, state, args.prompt, promptRecord)) {
    failures.push(`selected prompt contract ${finding.status}: ${finding.path}`);
  }
  const promptContent = promptPath && existsSync(promptPath) ? readFileSync(promptPath, "utf8") : "";
  const compactHeader = parseCodexCompactProfileHeader(promptContent);
  const compactProfile = promptRecord?.compact_profile ?? null;
  if (!compactProfile || !compactHeader) {
    failures.push(`selected prompt has no generated Codex compact-profile evidence: ${args.prompt}`);
  } else {
    const expectedHeader = {
      v: compactProfile.schema_version,
      id: compactProfile.profile_id,
      revision: compactProfile.canonical_revision,
      source_digest: compactProfile.canonical_source_digest,
      profile_fingerprint: compactProfile.profile_fingerprint,
      requested_contracts: compactProfile.requested_contracts,
      control_ids: compactProfile.control_ids,
      canonical_asset_ref_digest: `sha256:${hashText(JSON.stringify(compactProfile.canonical_asset_refs ?? []))}`,
      canonical_asset_refs: [],
    };
    if (JSON.stringify(compactHeader) !== JSON.stringify(expectedHeader)) failures.push(`compact-profile header does not match Codex install state: ${args.prompt}`);
    if (compactProfile.mode !== args.mode) failures.push(`compact-profile mode mismatch: ${args.prompt} requires ${compactProfile.mode}`);
    if (compactProfile.rendered_sha256 !== `sha256:${hashText(promptContent)}`) failures.push(`compact-profile rendered digest mismatch: ${args.prompt}`);
    if (compactProfile.canonical_source_digest !== state?.projection_plan?.canonical_source_digest) failures.push(`compact-profile canonical source digest does not match shared projection plan: ${args.prompt}`);
    if (compactProfile.profile_fingerprint !== state?.projection_plan?.fingerprint) failures.push(`compact-profile fingerprint does not match shared projection plan: ${args.prompt}`);
    for (const gate of args.requiredGates) if (!(state?.selected_skills ?? []).includes(gate)) capabilityMissing.push(gate);
    const selectedProfile = (state?.compact_runtime_profiles ?? []).find((profile) => profile.profile_id === compactProfile.profile_id);
    if (!selectedProfile || selectedProfile.rendered_sha256 !== compactProfile.rendered_sha256) failures.push(`compact profile is not selected in Codex install state: ${compactProfile.profile_id}`);
    for (const finding of inspectCodexProjectionCanonicalInputs(args.target, state?.projection_plan, { selectedSkills: state?.selected_skills })) {
      failures.push(`compact-profile canonical source ${finding.status}: ${finding.path}`);
    }
  }
  try { args.outputPath = resolveWithinTarget(args.target, args.output, "output"); } catch (error) { failures.push(error.message); }
  try {
    const managedRunnerPath = resolveWithinTarget(args.target, "scripts/codex-exec-runner.mjs", "managed runner");
    const canonicalManagedRunnerPath = existsSync(managedRunnerPath) ? realpathSync(managedRunnerPath) : managedRunnerPath;
    if (RUNNING_RUNNER_PATH !== canonicalManagedRunnerPath) {
      failures.push(`running runner is not the target managed runner: expected ${canonicalManagedRunnerPath}, received ${RUNNING_RUNNER_PATH}`);
    }
  } catch (error) {
    failures.push(error.message);
  }
  for (const runtime of MANAGED_CODEX_RUNTIME_FILES) {
    const relativePath = `scripts/${runtime}`;
    const record = state?.managed_files?.[relativePath];
    let runtimePath = null;
    try {
      runtimePath = resolveWithinTarget(args.target, relativePath, "managed Codex runtime");
    } catch (error) {
      failures.push(error.message);
      continue;
    }
    if (!state?.selected_runtime_scripts?.includes(runtime) || record?.kind !== "codex_runtime" || !existsSync(runtimePath)) {
      failures.push(`managed Codex runtime is missing or unselected: ${relativePath}`);
    } else if (hashText(readFileSync(runtimePath, "utf8")) !== record.sha256) {
      failures.push(`managed Codex runtime hash mismatch: ${relativePath}`);
    }
    if (runtime === "ask-shared.mjs" && existsSync(runtimePath) && ASK_SHARED_MODULE_PATH !== realpathSync(runtimePath)) {
      failures.push(`imported ask-shared runtime is not the target managed runtime: expected ${realpathSync(runtimePath)}, received ${ASK_SHARED_MODULE_PATH}`);
    }
  }
  if (args.diffBase) {
    try {
      args.diffRange = resolveDiffRange(args.target, args.diffBase);
    } catch (error) {
      failures.push(`invalid --diff-base: ${error.message}`);
    }
  }
  args.resultSchema = args.mode === "review" ? "scripts/codex-review-result.schema.json" : "scripts/codex-runner-result.schema.json";
  args.structuredResultSchemaPath = resolve(args.target, args.resultSchema);
  if (args.taskFile) {
    try {
      if (!lstatSync(args.taskFile).isFile()) throw new Error();
      if (args.outputPath && existsSync(args.outputPath) && realpathSync(args.taskFile) === realpathSync(args.outputPath)) {
        failures.push("--output must be distinct from --task-file");
      }
      args.task = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(args.taskFile));
      if (!args.task.trim() || args.task.includes("\0")) throw new Error();
    } catch {
      failures.push("--task-file must name a readable, nonempty regular UTF-8 text file");
    }
  }
  args.envelopeRecordSchemaPath = resolve(args.target, "scripts/execution-envelope-record.schema.json");
  args.riskActionSchemaPath = resolve(args.target, "scripts/codex-risk-action.schema.json");
  args.riskApprovalSchemaPath = resolve(args.target, "scripts/codex-risk-approval.schema.json");
  return { failures, warnings, capabilityMissing, state, stateDigest, promptPath, compactProfile };
}

function gitRevision(target, revision) {
  const result = spawnSync("git", ["rev-parse", "--verify", revision], { cwd: target, encoding: "utf8" });
  if (result.error || result.status !== 0 || !result.stdout.trim()) throw new Error(`cannot bind git ${revision}: ${result.stderr || result.error?.message || "unknown failure"}`);
  return result.stdout.trim();
}

function normalizedRepositoryId(target) {
  const result = spawnSync("git", ["config", "--get", "remote.origin.url"], { cwd: target, encoding: "utf8" });
  if (result.error || result.status !== 0 || !result.stdout.trim()) {
    throw new Error(`cannot bind logical repository identity from remote.origin.url: ${result.stderr || result.error?.message || "origin is missing"}`);
  }
  const raw = result.stdout.trim();
  let host;
  let repositoryPath;
  const scp = raw.includes("://") ? null : raw.match(/^(?:[^@/\s]+@)?([^:/\s]+):([^?#]+)$/u);
  if (scp) {
    [, host, repositoryPath] = scp;
  } else {
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      throw new Error("cannot bind logical repository identity: remote.origin.url must be an absolute network URL or SCP-style Git URL");
    }
    if (!parsed.hostname || parsed.password || parsed.search || parsed.hash || !["https:", "http:", "ssh:", "git:"].includes(parsed.protocol)) {
      throw new Error("cannot bind logical repository identity: remote.origin.url is unsupported or contains credentials/query/fragment data");
    }
    if ((parsed.protocol === "https:" || parsed.protocol === "http:") && parsed.username) {
      throw new Error("cannot bind logical repository identity: HTTP(S) origin must not contain credentials");
    }
    host = parsed.hostname;
    repositoryPath = parsed.pathname;
  }
  repositoryPath = repositoryPath.replace(/^\/+|\/+$/gu, "").replace(/\.git$/u, "");
  if (!/^[A-Za-z0-9._/-]+$/u.test(repositoryPath) || repositoryPath.includes("//") || repositoryPath.split("/").includes("..")) {
    throw new Error("cannot bind logical repository identity: remote repository path is not canonical");
  }
  return `${host.toLowerCase()}/${repositoryPath}`;
}

function repositoryIdentity(target) {
  const gitDirectoryResult = spawnSync("git", ["rev-parse", "--path-format=absolute", "--git-dir"], { cwd: target, encoding: "utf8" });
  if (gitDirectoryResult.error || gitDirectoryResult.status !== 0) throw new Error(`cannot bind repository identity: ${gitDirectoryResult.stderr || gitDirectoryResult.error?.message || "unknown failure"}`);
  const canonicalTarget = realpathSync(target);
  const canonicalGitDirectory = realpathSync(gitDirectoryResult.stdout.trim());
  return {
    repository_id: normalizedRepositoryId(target),
    repository_identity_sha256: canonicalRiskDigest({ canonical_target: canonicalTarget, canonical_git_directory: canonicalGitDirectory }),
    head_sha: gitRevision(target, "HEAD^{commit}"),
    tree_sha: gitRevision(target, "HEAD^{tree}"),
  };
}

function riskInvocation(args, state, compactProfile, prompt, action) {
  const environment = resolveRiskExecutionEnvironment();
  return {
    repository: repositoryIdentity(args.target),
    target_scope: action.target_scope,
    prompt: {
      entry_id: args.prompt,
      rendered_sha256: compactProfile.rendered_sha256,
      invocation_sha256: `sha256:${hashText(prompt)}`,
    },
    profile: {
      installed_profile: state.selected_profile,
      profile_id: compactProfile.profile_id,
      profile_schema_version: compactProfile.schema_version,
      canonical_revision: compactProfile.canonical_revision,
      canonical_source_digest: compactProfile.canonical_source_digest,
      profile_fingerprint: compactProfile.profile_fingerprint,
    },
    executor: {
      ...resolveRiskCodexExecutor(args.codexBin, args.target),
      output_path: args.output,
      candidate_network_access: "disabled",
    },
    environment: environment.policy,
    runtime_policy: riskCodexRuntimePolicy(),
    mode: args.mode,
    sandbox: args.sandbox,
    required_gates: args.requiredGates,
    risk_gate: action.risk_gate,
    operation: action.operation,
    permitted_effects: action.permitted_effects,
    prohibited_effects: action.prohibited_effects,
  };
}

function evaluateRiskApproval(args, state, compactProfile, prompt) {
  const actionEvidence = readRiskAction(args.riskAction, { schemaPath: args.riskActionSchemaPath });
  const request = createRiskApprovalRequest({ actionEvidence, invocation: riskInvocation(args, state, compactProfile, prompt, actionEvidence.value) });
  const enforcement = {
    enforcement_status: "not_started",
    promotion_status: "not_started",
    workspace_base_sha256: null,
    delta_sha256: null,
    observed_effects: [],
    promoted_paths: [],
  };
  if (!args.riskApproval) return { status: "requested", execution_status: "not_executed", ...enforcement, request, approval_file_sha256: null, rendered_invocation_sha256: null, rejection_reasons: [] };
  const verified = verifyRiskApproval({
    approvalPath: args.riskApproval,
    approvalSha256: args.riskApprovalSha256,
    expectedRequest: request,
    target: args.target,
    schemaPath: args.riskApprovalSchemaPath,
  });
  return {
    status: verified.status,
    execution_status: "not_executed",
    ...enforcement,
    request,
    approval_file_sha256: verified.status === "approved" ? verified.evidence.file_sha256 : null,
    rendered_invocation_sha256: null,
    rejection_reasons: verified.reasons,
  };
}

function renderApprovedRiskPrompt(prompt, request) {
  const context = [
    "Runner-authorized exact risk action:",
    `- Approval request digest: ${request.request_sha256}`,
    `- Operation: ${request.action.operation}`,
    `- Target scope: ${request.action.target_scope.join(", ")}`,
    `- Permitted effects: ${request.action.permitted_effects.join(", ")}`,
    `- Prohibited effects: ${request.action.prohibited_effects.join(", ")}`,
    "- Execute only this exact approved action. Stop if any bound field no longer matches.",
    "Exact approval request:",
    "```json",
    JSON.stringify(request, null, 2),
    "```",
  ].join("\n");
  return `${prompt.trimEnd()}\n\n${context}\n`;
}

function resolveDiffRange(target, value) {
  if (!value || value.startsWith("-") || /[\0\r\n\s]/.test(value)) throw new Error("must be a revision or A..B / A...B range without options or whitespace");
  const separator = value.includes("...") ? "..." : value.includes("..") ? ".." : null;
  const endpoints = separator ? value.split(separator) : [value];
  if (endpoints.length > 2 || endpoints.some((endpoint) => !endpoint)) throw new Error("range endpoints must be non-empty");
  const revisions = endpoints.map((endpoint) => {
    const result = spawnSync("git", ["rev-parse", "--verify", `${endpoint}^{commit}`], { cwd: target, encoding: "utf8" });
    if (result.error || result.status !== 0) throw new Error(`revision is not a commit: ${endpoint}`);
    return result.stdout.trim();
  });
  return separator ? revisions.join(separator) : revisions[0];
}

function gitDiffContext(args) {
  if (!args.diffBase) {
    return "";
  }
  const result = spawnSync("git", ["diff", "--patch", args.diffRange, "--"], {
    cwd: args.target,
    encoding: "utf8",
    maxBuffer: 5 * 1024 * 1024,
  });
  if (result.status !== 0) {
    return `Git diff context unavailable for ${args.diffBase}:\n${result.stderr || result.stdout || "unknown git diff failure"}`;
  }
  if (args.mode === "review" && result.stdout.trim()) {
    args.diffDigest = hashText(result.stdout);
    const files = spawnSync("git", ["diff", "--name-only", "--no-renames", "-z", args.diffRange, "--"], {
      cwd: args.target, encoding: "utf8", maxBuffer: 5 * 1024 * 1024,
    });
    if (files.status === 0) args.diffFiles = new Set(files.stdout.split("\0").filter(Boolean));
  }
  return result.stdout.trim() ? `Git diff context (${args.diffBase}):\n${result.stdout}` : `Git diff context (${args.diffBase}): empty diff.`;
}

function buildPrompt(args, state, promptPath, compactProfile) {
  const template = readFileSync(promptPath, "utf8");
  // A replacement callback keeps $&, $` and $' in the task literal. The composed
  // prompt (including these limits) participates in exact risk-action approval.
  if (template.split("$ARGUMENTS").length !== 2) throw new Error("managed template needs one task placeholder");
  const prompt = template.replace("$ARGUMENTS", () => args.task ?? "Use only established task context. If scope is unknown, hold dependent edits.");
  const diff = gitDiffContext(args);
  const reviewSignalObservation = args.mode !== "review"
    ? "not applicable"
    : !args.gatesObserved
      ? "unobserved"
      : args.observedSignals.length > 0
        ? args.observedSignals.join(", ")
        : "none";
  const context = [
    "Repository context:",
    `- Codex profile: ${state?.selected_profile ?? "unknown"}`,
    `- Compact runtime profile: ${compactProfile?.profile_id ?? "unavailable"}`,
    `- Requested contracts: ${(compactProfile?.requested_contracts ?? []).join(", ") || "unavailable"}`,
    `- Selected skills: ${(state?.selected_skills ?? []).join(", ") || "unknown"}`,
    `- Runner mode: ${args.mode}`,
    `- Sandbox: ${args.sandbox}`,
    `- Required gates: ${args.gatesObserved ? args.requiredGates.join(", ") || "none" : "unobserved"}`,
    `- Review signal observation: ${reviewSignalObservation}`,
    `- Derived additional review gates: ${args.mode === "review" ? args.additionalRequiredGates.join(", ") || "none" : "not applicable"}`,
    ...(args.mode === "review" ? [
      "- Fill review_observation with coverage complete, limited or unclassified. Check the full requested target before declaring complete; narrow reviews are limited.",
      "- For complete coverage list every changed path in checked_refs, optionally with #symbol. Use those exact refs for signals, one per ID in schemas/review-signal-gate-map.json.",
      "- Without a supplied diff, leave checked_refs and signals empty and report unclassified coverage. List concrete checks in control.evidence_status.checked.",
      "- Add baseline discoveries to supplied signals, deduplicate and derive the ordered gate union. Never execute an unavailable gate. Report unperformed checks as insufficient_evidence.",
      "- Never approve without full classification, complete evidence and explicit final decision authority.",
      `- Missing selected gates: ${args.missingReviewSkills.join(", ") || "none"}`,
      `- Baseline review gate: ${(CODEX_PROMPT_CONTRACTS[args.prompt]?.requiredGates ?? []).join(", ") || "none"}`,
      `- Final review gate requested: ${args.finalDecision ? CODEX_PROMPT_CONTRACTS[args.prompt]?.conditionalGates?.finalDecision ?? "none" : "none"}`,
      "- For each derived additional gate, emit exactly: - <gate>: status=<pass|pass_with_comments|fail|insufficient_evidence>; evidence=<text>; signals=<comma-separated exact signal IDs>",
    ] : []),
    "Evidence boundary: file projection and sensors do not prove business correctness.",
    "Managed runner result boundary:",
    `- Return only the JSON object required by ${args.resultSchema}.`,
    "- Put the domain artifact in response_markdown without an Execution Envelope marker.",
    "- Put evidence_status, stop_reason, and next_action in control; do not infer them from prose.",
    "- Omit route fields. The runner derives them from this validated compact profile.",
  ];
  return [prompt, "", context.join("\n"), diff ? `\n${diff}` : ""].join("\n");
}

function runCodex(args, prompt, codexBin = args.codexBin) {
  mkdirSync(dirname(args.outputPath), { recursive: true });
  const temporaryOutput = `.agents/runs/codex-run-${process.pid}-${Date.now()}.json`;
  const temporaryOutputPath = resolveWithinTarget(args.target, temporaryOutput, "temporary output");
  mkdirSync(dirname(temporaryOutputPath), { recursive: true });
  const commandArgs = ["exec", "--sandbox", args.sandbox, "--output-schema", args.resultSchema, "--output-last-message", temporaryOutput];
  const result = spawnSync(codexBin, commandArgs, {
    cwd: args.target,
    // The parent records this run. Project chat hooks must not count it again.
    env: { ...process.env, ASK_CODEX_MANAGED_RUN: "1" },
    encoding: "utf8",
    input: prompt,
    maxBuffer: 10 * 1024 * 1024,
  });
  const outputExists = existsSync(temporaryOutputPath);
  const finalOutput = outputExists ? readFileSync(temporaryOutputPath, "utf8") : "";
  const acceptedOutput = !result.error && result.status === 0 && outputExists && finalOutput.trim().length > 0;
  if (!acceptedOutput && outputExists) unlinkSync(temporaryOutputPath);
  return {
    command: [codexBin, ...commandArgs, "<stdin-prompt>"].join(" "),
    exitCode: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    error: result.error?.message ?? null,
    temporaryOutputPath: acceptedOutput ? temporaryOutputPath : null,
    finalOutput: acceptedOutput ? finalOutput : "",
  };
}

async function runCodexInRiskWorkspace(args, prompt, executorBinding, riskContext, riskEnvironment) {
  const temporaryOutput = `.agents/runs/codex-risk-${process.pid}-${Date.now()}.json`;
  const temporaryOutputPath = resolve(riskContext.workspace, temporaryOutput);
  mkdirSync(dirname(temporaryOutputPath), { recursive: true });
  const commandArgs = ["exec", ...RISK_CODEX_POLICY_ARGS, "--sandbox", args.sandbox, "--output-schema", "scripts/codex-runner-result.schema.json", "--output-last-message", temporaryOutput];
  const result = await runInRiskWorkspace({
    context: riskContext,
    executable: executorBinding.spawn_path,
    executorBinding,
    args: commandArgs,
    input: prompt,
    env: riskEnvironment.environment,
    environmentPolicy: riskEnvironment.policy,
  });
  const outputExists = existsSync(temporaryOutputPath);
  let finalOutput = "";
  let outputError = null;
  if (outputExists) {
    const status = lstatSync(temporaryOutputPath);
    if (status.isSymbolicLink() || !status.isFile() || status.nlink !== 1) {
      outputError = "isolated Codex output must be a regular non-symlink, non-hard-linked file";
    } else {
      finalOutput = readFileSync(temporaryOutputPath, "utf8");
    }
    unlinkSync(temporaryOutputPath);
  }
  const acceptedOutput = !result.error && !outputError && result.exitCode === 0 && finalOutput.trim().length > 0;
  return {
    ...result,
    error: result.error ?? outputError,
    temporaryOutputPath: null,
    temporaryOutput,
    finalOutput: acceptedOutput ? finalOutput : "",
  };
}

function runnerBinding(args, compactProfile) {
  return {
    adapter_id: "codex",
    entry_id: args.prompt,
    mode: args.mode,
    profile_id: compactProfile.profile_id,
    profile_schema_version: compactProfile.schema_version,
    canonical_revision: compactProfile.canonical_revision,
    canonical_source_digest: compactProfile.canonical_source_digest,
    profile_fingerprint: compactProfile.profile_fingerprint,
    rendered_sha256: compactProfile.rendered_sha256,
  };
}

function reviewDecision(args, responseMarkdown) {
  if (args.mode !== "review" || !args.finalDecision) return null;
  const lines = responseMarkdown.split(/\r?\n/u);
  const matches = [];
  let activeFence = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (activeFence) {
      if (isMarkdownFenceClosing(line, activeFence)) activeFence = null;
      continue;
    }
    const opening = markdownFenceOpening(line);
    if (opening) {
      activeFence = opening;
      continue;
    }
    if (!/^ {0,3}Decision:[ \t]*$/u.test(line)) continue;
    let decisionLine = index + 1;
    while (decisionLine < lines.length && lines[decisionLine].trim() === "") decisionLine += 1;
    const match = lines[decisionLine]?.match(/^ {0,3}-[ \t]*(approve(?: with comments)?|request changes|block|insufficient evidence)[ \t]*$/iu);
    if (match) matches.push(match[1]);
  }
  return matches.length === 1 ? matches[0].toLowerCase().replace(/\s+/gu, "_") : null;
}

function envelopeForControl(args, compactProfile, control, { riskApproval = null, responseMarkdown = "", dynamicFieldsSource } = {}) {
  const contract = CODEX_PROMPT_CONTRACTS[args.prompt];
  const secondary = (compactProfile.requested_contracts ?? []).filter((item) => item !== compactProfile.primary_contract);
  const internal = {
    primary: compactProfile.primary_contract,
    ...(secondary.length > 0 ? { secondary } : {}),
  };
  const parsedReviewDecision = reviewDecision(args, responseMarkdown);
  const blockedBeforeReview = dynamicFieldsSource === "runner_observation" && control.stop_reason.status === "capability_missing";
  if (args.mode === "review" && args.finalDecision && !blockedBeforeReview && !parsedReviewDecision) throw new Error("final review output must contain exactly one closed Decision value");
  return {
    schema_version: "1.0.0",
    route: {
      work_mode: contract.route.workMode,
      operating_mode: "delivery_quality",
      user_facing: contract.route.userFacing,
      internal,
    },
    evidence_status: control.evidence_status,
    stop_reason: control.stop_reason,
    next_action: control.next_action,
    ...(riskApproval ? { risk_approval: riskApproval } : {}),
    ...(parsedReviewDecision ? { review_decision: parsedReviewDecision } : {}),
  };
}

function recordForControl(args, compactProfile, responseMarkdown, control, { dynamicFieldsSource, controlInputSha256 = null, riskApproval = null } = {}) {
  const envelope = envelopeForControl(args, compactProfile, control, { riskApproval, responseMarkdown, dynamicFieldsSource });
  const envelopeErrors = validateExecutionEnvelope(envelope);
  if (envelopeErrors.length > 0) throw new Error(`structured control cannot produce a canonical Execution Envelope: ${envelopeErrors.join("; ")}`);
  const emissionClass = selectExecutionEnvelopeEmission({
    mode: args.mode,
    stopStatus: envelope.stop_reason.status,
    diagnostic: args.diagnosticEnvelope,
  });
  const record = buildExecutionEnvelopeRecord({
    emissionClass,
    authority: {
      owner: "runner",
      fixed_fields_source: "compact_profile",
      dynamic_fields_source: dynamicFieldsSource,
    },
    binding: runnerBinding(args, compactProfile),
    envelope,
    responseMarkdown,
    controlInputSha256,
  });
  const errors = validateExecutionEnvelopeRecord(record, { schemaPath: args.envelopeRecordSchemaPath, responseMarkdown });
  if (errors.length > 0) throw new Error(`runner-owned Execution Envelope record is invalid: ${errors.join("; ")}`);
  return record;
}

// Bind observations to the actual input. A symbol is a locator within a file,
// not proof that the model read it or interpreted the change correctly.
function checkedReviewPaths(refs, files) {
  const checked = new Set();
  for (const ref of refs) {
    const file = files?.has(ref) ? ref : ref.includes("#") ? ref.slice(0, ref.lastIndexOf("#")) : null;
    if (!file || /[\r\n\0]/u.test(ref) || !files?.has(file) || (file !== ref && !ref.slice(file.length + 1).trim())) {
      throw new Error("review evidence must reference the supplied diff");
    }
    checked.add(file);
  }
  return checked;
}

function reconcileReview(args, value) {
  const observation = value.review_observation;
  const registry = readReviewSignalGateMap(args.target);
  let route = deriveReviewSignalGateRoute(registry, args.observedSignals);
  let gap = args.gatesObserved ? null : "required_gate_observation";
  if (observation) {
    const { coverage, checked_refs: refs, signals } = observation;
    if (coverage === "complete" && !refs.length) throw new Error("complete classification needs checked file refs");
    const checked = checkedReviewPaths(refs, args.diffFiles);
    if (signals.some(signal => !refs.includes(signal.ref))) throw new Error("review signal lacks a checked ref");
    const discovered = deriveReviewSignalGateRoute(registry, signals.map(signal => signal.id));
    if (discovered.issues.length) throw new Error("invalid or duplicate discovered review signal");
    const union = [...new Set([...args.observedSignals, ...discovered.observed_signals])];
    route = deriveReviewSignalGateRoute(registry, union);
    const omitted = [...(args.diffFiles ?? [])].filter(path => !checked.has(path));
    gap = coverage === "complete" ? null : `review coverage: ${coverage}`;
    if (omitted.length) gap = `Unchecked paths: ${omitted.join(", ")}`;
    args.reviewObservation = observation;
  }
  if (args.diffBase) {
    const current = { ...args, diffDigest: null, diffFiles: null };
    gitDiffContext(current);
    if (!args.diffDigest || !current.diffFiles?.size || current.diffDigest !== args.diffDigest ||
        resolveDiffRange(args.target, args.diffBase) !== args.diffRange) {
      gap = "review target unavailable or changed";
    }
  }
  applyReviewRoute(args, route, !gap);
  args.reviewRoute = route;
  const missing = route.additional_gates.filter(gate => !args.reviewState.selected_skills.includes(gate));
  args.missingReviewSkills = missing;
  prepareReviewResult(value, {
    route, registry, missing, target: args.target, final: args.finalDecision, classificationGap: gap,
    guidance: missing.length ? capabilityGuidance(args.reviewState, missing) : null,
  });
}

function parseStructuredResult(args, compactProfile, rawOutput, { riskApproval = null } = {}) {
  let value;
  try {
    value = JSON.parse(rawOutput);
  } catch (error) {
    throw new Error(`Codex structured result is invalid JSON: ${error.message}`);
  }
  const legacyReview = args.mode === "review" && value?.schema_version === "1.0.0";
  const schemaPath = legacyReview ? resolve(args.target, "scripts/codex-runner-result.schema.json") : args.structuredResultSchemaPath;
  const schemaErrors = validateJsonSchema(value, { schemaPath });
  if (schemaErrors.length > 0) throw new Error(`Codex structured result does not match its schema: ${schemaErrors.join("; ")}`);
  if (hasExecutionEnvelopeMarker(value.response_markdown)) throw new Error("Codex response_markdown duplicates the runner-owned Execution Envelope");
  const controlInputSha256 = `sha256:${hashText(rawOutput)}`;
  if (args.mode === "review") reconcileReview(args, value);
  const record = recordForControl(args, compactProfile, value.response_markdown, value.control, {
    dynamicFieldsSource: "structured_runtime_result",
    controlInputSha256,
    riskApproval,
  });
  return { value, record };
}

function runnerObservedStop(args, compactProfile, { status, details, missing, nextAction, responseMarkdown, riskApproval = null }) {
  return {
    responseMarkdown,
    record: recordForControl(args, compactProfile, responseMarkdown, {
      evidence_status: {
        checked: [`managed compact profile ${compactProfile.profile_id}`],
        missing,
      },
      stop_reason: {
        status,
        details,
        human_decision_required: status === "risk_gate" ? ["specific approval for the risk-gated action"] : [],
        stop_if: details,
      },
      next_action: nextAction,
    }, { dynamicFieldsSource: "runner_observation", riskApproval }),
  };
}

function writeOwnedTemporary(path, bytes, owned) {
  const descriptor = openSync(path, "wx", 0o600);
  try {
    owned.set(path, fstatSync(descriptor));
    writeFileSync(descriptor, bytes);
  } finally { closeSync(descriptor); }
}

function removeOwnedFile(path, identity) {
  if (!existsSync(path)) return;
  const current = lstatSync(path);
  if (current.dev !== identity.dev || current.ino !== identity.ino) throw new Error(`runtime temporary ownership changed: ${path}`);
  unlinkSync(path);
}

function prepareOutputCandidate(args, responseMarkdown, record) {
  const output = renderExecutionEnvelopeProjection(responseMarkdown, record);
  const nonce = `${process.pid}-${Date.now()}`;
  const temporaryOutputPath = resolveWithinTarget(args.target, `${args.output}.ask-${nonce}.tmp`, "temporary managed output");
  const temporaryRecordPath = resolveWithinTarget(args.target, `${args.output}.ask-${nonce}.record.json`, "temporary envelope record");
  const candidate = { output, temporaryOutputPath, temporaryRecordPath, owned: new Map() };
  try {
    mkdirSync(dirname(temporaryOutputPath), { recursive: true });
    writeOwnedTemporary(temporaryOutputPath, output, candidate.owned);
    writeOwnedTemporary(temporaryRecordPath, `${JSON.stringify(record, null, 2)}\n`, candidate.owned);
    return candidate;
  } catch (error) {
    try { cleanupCandidate(candidate); }
    catch (cleanupError) { throw new Error(`${error.message}; candidate cleanup failed: ${cleanupError.message}`, { cause: error }); }
    throw error;
  }
}

function cleanupCandidate(candidate) {
  const failures = [];
  for (const [path, identity] of candidate.owned) {
    try { removeOwnedFile(path, identity); }
    catch (error) { failures.push(error.message); }
  }
  if (failures.length) throw new Error(failures.join("; "));
}

function insidePath(path, root) {
  return path === root || path.startsWith(`${root}/`);
}

function persistEnvelopeRecord(args, record) {
  const logicalPath = `ask-runtime/execution-envelopes/${record.record_id}.json`;
  const storageDirectory = resolveObservabilityPath(args.target, "ask-runtime/execution-envelopes");
  const recordPath = resolveObservabilityPath(args.target, logicalPath);
  const gitDirectory = resolveGitDirectory(args.target);
  const allowedRoot = realpathSync(gitDirectory ?? args.target);
  let existingParent = storageDirectory;
  while (!existsSync(existingParent)) existingParent = dirname(existingParent);
  if (!insidePath(realpathSync(existingParent), allowedRoot)) throw new Error("Execution Envelope record store escapes runtime-owned storage through a symbolic link");
  mkdirSync(storageDirectory, { recursive: true });
  if (!insidePath(realpathSync(storageDirectory), allowedRoot)) throw new Error("Execution Envelope record store escapes runtime-owned storage through a symbolic link");
  const bytes = `${JSON.stringify(record, null, 2)}\n`;
  if (existsSync(recordPath)) {
    const stats = lstatSync(recordPath);
    if (stats.isSymbolicLink() || !stats.isFile()) throw new Error("Execution Envelope record path must be a regular runtime-owned file");
    if (readFileSync(recordPath, "utf8") !== bytes) throw new Error("content-addressed Execution Envelope record conflicts with existing bytes");
    return { logicalPath, recordPath, digest: `sha256:${hashText(bytes)}`, created: false };
  }
  const temporaryPath = `${recordPath}.${process.pid}-${Date.now()}.tmp`;
  const owned = new Map();
  try {
    writeOwnedTemporary(temporaryPath, bytes, owned);
    renameSync(temporaryPath, recordPath);
  } finally {
    if (owned.has(temporaryPath)) removeOwnedFile(temporaryPath, owned.get(temporaryPath));
  }
  return { logicalPath, recordPath, digest: `sha256:${hashText(bytes)}`, created: true, identity: owned.get(temporaryPath) };
}

function runSensors(args, outputPath, recordPath) {
  const sensorArgs = ["scripts/ask-sensors.mjs", "--target", args.target, "--mode", args.mode, "--input", outputPath, "--envelope-record", recordPath];
  for (const gate of args.requiredGates) sensorArgs.push("--required-gate", gate);
  for (const signal of args.observedSignals) sensorArgs.push("--observed-signal", signal);
  if (args.diagnosticEnvelope) sensorArgs.push("--diagnostic");
  const result = spawnSync(process.execPath, sensorArgs, {
    cwd: args.target,
    encoding: "utf8",
    maxBuffer: 5 * 1024 * 1024,
  });
  const status = result.stdout.match(SENSOR_STATUS_PATTERN)?.[1] ?? "unknown";
  return {
    status,
    exitCode: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function publishOutput(args, responseMarkdown, record, { inspectDomainOutput = true, promote = null } = {}) {
  const candidate = prepareOutputCandidate(args, responseMarkdown, record);
  let sensorResult = null;
  let promotion = null;
  let persistence = null;
  try {
    const inspection = inspectExecutionEnvelopeRecordEmission(candidate.output, record, { schemaPath: args.envelopeRecordSchemaPath });
    if (inspection.status !== "valid") throw new Error(`runner output projection is invalid: ${inspection.errors.join("; ")}`);
    if (inspectDomainOutput) {
      sensorResult = runSensors(args, candidate.temporaryOutputPath, candidate.temporaryRecordPath);
      if (sensorResult.exitCode !== 0 || sensorResult.status !== "pass") {
        cleanupCandidate(candidate);
        return { published: false, sensorResult, persistence: null };
      }
    }
    removeOwnedFile(candidate.temporaryRecordPath, candidate.owned.get(candidate.temporaryRecordPath));
    // Sensors have accepted the staged output. The exact owned output temporary
    // is the only additional checkout path excluded from the promotion baseline.
    if (promote) promotion = promote(candidate.temporaryOutputPath);
    persistence = persistEnvelopeRecord(args, record);
    renameSync(candidate.temporaryOutputPath, args.outputPath);
  } catch (error) {
    const failures = [];
    if (persistence?.created) {
      try {
        if (`sha256:${hashText(readFileSync(persistence.recordPath))}` !== persistence.digest) throw new Error("published record bytes changed; preserving changed record");
        removeOwnedFile(persistence.recordPath, persistence.identity);
      } catch (cleanupError) { failures.push(`record cleanup failed: ${cleanupError.message}`); }
    }
    if (promotion) {
      try { promotion.rollback(); }
      catch (rollbackError) {
        error.rollback_failed = true;
        error.recovery_path = rollbackError.recovery_path;
        error.remaining_paths = rollbackError.remaining_paths;
        failures.push(rollbackError.message);
      }
    }
    try { cleanupCandidate(candidate); }
    catch (cleanupError) { failures.push(`candidate cleanup failed: ${cleanupError.message}`); }
    if (failures.length) error.message += `; ${failures.join("; ")}`;
    error.sensorResult = sensorResult;
    throw error;
  }
  // Output rename is the publication commit point. After that, cleanup failure
  // must report the committed promotion, never claim that it was rolled back.
  let cleanupError = null;
  if (promotion) {
    try { promotion.finalize(); }
    catch (error) { cleanupError = error.message; }
  }
  return { published: true, sensorResult, persistence, cleanupError };
}

function resultStatus({ preflightResult, codexResult, sensorResult, dryRun, approvalBlocked, capabilityBlocked, record, published, structuredError }) {
  if (preflightResult.failures.length > 0) {
    return { status: "insufficient_evidence", evidenceLevel: "unknown" };
  }
  if (approvalBlocked || capabilityBlocked) {
    return { status: "insufficient_evidence", evidenceLevel: "runtime_detected" };
  }
  if (dryRun) {
    return { status: "ready_to_execute", evidenceLevel: "projected" };
  }
  if (!codexResult || codexResult.error) {
    return { status: "execution_failed", evidenceLevel: "projected" };
  }
  if (codexResult.exitCode !== 0) {
    return { status: "execution_failed", evidenceLevel: "runtime_detected" };
  }
  if (!codexResult.finalOutput.trim()) {
    return { status: "insufficient_evidence", evidenceLevel: "runtime_detected" };
  }
  if (structuredError || !record || !published) {
    return { status: "insufficient_evidence", evidenceLevel: "executed" };
  }
  if (["none", "completed"].includes(record.envelope.stop_reason.status) && sensorResult?.exitCode === 0 && sensorResult?.status === "pass") {
    return { status: "executed", evidenceLevel: "executed" };
  }
  return { status: "insufficient_evidence", evidenceLevel: "executed" };
}

// The optional graph belongs to the selected project CLI. Keep it outside
// the runner's static module dependencies and verify the projection again
// after implementation, before starting the CLI.
function prepareRunnerGraph(target, { state, stateDigest }) {
  const entry = ".agents/skills/traceability-visualization/references/traceability.mjs";
  const plan = state.projection_plan;
  if (!plan.projected_managed_assets.some(asset => asset.asset_kind === "skills" && asset.path === entry))
    throw new Error("Missing managed model graph entry");
  const cli = resolveWithinTarget(target, entry, "model graph CLI");
  const digest = (path, optional = false) => {
    const file = resolveWithinTarget(target, path, "model input");
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (!stat && optional) return null;
    if (!stat?.isFile() || realpathSync(file) !== file) throw new Error("Unexpected model input path");
    return hashText(readFileSync(file));
  };
  const profile = digest(".ask/models/profile.json");
  const output = ".ask/cache/model-graph.json";
  const previous = digest(output, true);
  const config = digest(".ask/config/project.json", true);
  const inputs = [stateDigest, profile, previous];
  if (config !== null) inputs.push(config);
  const snapshot = hashText(JSON.stringify(inputs));
  return () => {
    if (digest(CODEX_STATE_PATH) !== stateDigest || digest(".ask/models/profile.json") !== profile || digest(output, true) !== previous
      || digest(".ask/config/project.json", true) !== config
      || inspectCodexDiscoverySkillAssets(target, state).length
      || inspectCodexProjectionCanonicalInputs(target, plan, { selectedSkills: state.selected_skills }).length)
      throw new Error("Model inputs changed during execution");
    for (const input of plan.renderer_inputs.canonical) {
      if (input.role === "runtime_source" && "sha256:" + digest(input.path) !== input.digest)
        throw new Error("Model runtime changed during execution");
    }
    const result = spawnSync(process.execPath, [cli, "--sync-graph", "--if-snapshot", snapshot], { cwd: target, encoding: "utf8" });
    if (result.status !== 0) throw new Error("Model graph refresh failed");
    return JSON.parse(result.stdout);
  };
}

function capabilityGuidance(state, missing) {
  // A caller can supply arbitrary gate IDs. Only name an upgrade when the
  // installed routing evidence identifies one provider for every missing gate.
  const fixtures = state.skill_closure?.routing_fixtures ?? [];
  const providers = missing.map(id => fixtures.find(f =>
    f.selected_route === id && f.outcome === "capability_missing")?.recommended_profile);
  const profile = providers[0];
  const choice = ["daily", "organizational"].includes(profile) && providers.every(p => p === profile)
    ? `Consider the ${profile} profile or a closed installer --skills selection that preserves existing choices.`
    : "Check whether a supported profile or a closed installer --skills selection can supply all missing capabilities.";
  return `Independent work can continue with the current selection. ${choice} For a profile change, review setup plan and setup check. Only after approval run setup apply. Verify the selection before retrying.`;
}

// Keep untrusted values inside their labelled line, without changing machine records.
function terminalLine(value) {
  return String(value).replace(/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu,
    char => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

function printResult(report, json, diagnostic) {
  if (json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  console.log(`Codex runner: ${report.status}`);
  console.log(`Evidence level: ${report.evidence_level}`);
  console.log(`Output: ${terminalLine(report.output_path ?? "not written")}`);
  console.log(`Sensor status: ${report.sensor_status ?? "not run"}`);
  if (report.model_graph) console.log(`Model graph: ${report.model_graph.status}${report.model_graph.coverage ? " (" + report.model_graph.coverage + ")" : ""}`);
  // A candidate rejected by sensors or publication is not user guidance.
  const record = report.execution_envelope_record;
  const envelope = record?.persisted || record?.authority.dynamic_fields_source === "runner_observation" ? record.envelope : null;
  if (envelope && !["none", "completed"].includes(envelope.stop_reason.status)) {
    console.log(`Stopped (${envelope.stop_reason.status}): ${terminalLine(envelope.stop_reason.details.join(" "))}`);
    for (const decision of envelope.stop_reason.human_decision_required) console.log(`Decision needed: ${terminalLine(decision)}`);
    console.log(`Next: ${terminalLine(envelope.next_action)}`);
  }
  for (const gap of envelope?.evidence_status.missing ?? []) {
    if (!envelope.stop_reason.details.some(detail => detail.includes(gap))) console.log(`Unverified: ${terminalLine(gap)}`);
  }
  if (report.execution_evidence.required_gates.missing_evidence.includes("required_gate_observation")) {
    console.log("Gate classification was not observed. Required checks remain unconfirmed.");
  }
  if (diagnostic) {
    console.log(`Envelope emission: ${report.execution_envelope_record?.emission_class ?? "not available"}`);
    console.log(`Envelope record: ${terminalLine(report.execution_envelope_record?.logical_path ?? "not persisted")}`);
    console.log(`Requested contracts: ${report.execution_evidence.requested_contracts.contracts.length}`);
    console.log(`Required gates evidence: ${report.execution_evidence.required_gates.evidence_level}`);
    if (report.mode === "review") {
      console.log(`Required review gates: ${report.execution_evidence.required_gates.gates.join(", ")}`);
      const results = report.execution_evidence.review_results;
      console.log(`Reported review results: ${results?.map(row => row.gate + "=" + row.status).join(", ") || "unknown"}`);
    }
    console.log(`Projected contracts evidence: ${report.execution_evidence.projected_contracts.evidence_level}`);
    console.log(`Runtime-detected compact output profile evidence: ${report.execution_evidence.runtime_detected_profile.evidence_level}`);
    console.log(`Runtime-loaded contracts evidence: ${report.execution_evidence.runtime_loaded_contracts.evidence_level}`);
    console.log(`Applied output contracts evidence: ${report.execution_evidence.applied_output_contracts.evidence_level}`);
    console.log(`Workflow contract application evidence: ${report.execution_evidence.workflow_contract_application.evidence_level}`);
    console.log(`Risk/approval contract application evidence: ${report.execution_evidence.risk_approval_contract_application.evidence_level}`);
    console.log(`Verification contract application evidence: ${report.execution_evidence.verification_contract_application.evidence_level}`);
  }
  console.log("Boundary: ask-sensors is report-only and does not prove business correctness.");
  if (report.failures.length > 0) {
    console.log("Failures:");
    for (const failure of report.failures) {
      console.log(`- ${terminalLine(failure)}`);
    }
  }
  if (report.warnings.length > 0) {
    console.log("Warnings:");
    for (const warning of report.warnings) {
      console.log(`- ${terminalLine(warning)}`);
    }
  }
}

export function createRunnerMetricsBoundary({ sourcePath = fileURLToPath(import.meta.url) } = {}) {
  const boundary = { task_id: randomUUID(), run_id: randomUUID(), source: null };
  try {
    boundary.source = `source:codex-exec-runner:sha256:${createHash("sha256").update(JSON.stringify(readFileSync(sourcePath, "utf8"))).digest("hex")}`;
  } catch { /* Optional metrics must never prevent normal runner execution. */ }
  return boundary;
}

export async function recordCodexRunnerBoundary(report, { projectRoot, boundary, attempted = false } = {}) {
  if (!attempted) return { status: "skip", reason: "no_execution_boundary" };
  try {
    const { collectCodexRunnerMetrics } = await import("./codex-metrics-collector.mjs");
    return collectCodexRunnerMetrics({ projectRoot, report, boundary });
  } catch {
    return { status: "degraded", reason: "collector_unavailable" };
  }
}

async function main() {
try {
  const args = parseArgs(process.argv.slice(2));
  // Freeze before preflight/child execution, with optional failure isolated.
  const metricsBoundary = createRunnerMetricsBoundary();
  const preflightResult = preflight(args);
  let codexResult = null;
  let sensorResult = null;
  let command = null;
  let envelopeRecord = null;
  let publication = null;
  let structuredError = null;
  let refreshGraph = null;
  const readOnlyReviewRiskEvaluation = args.mode === "review" && args.sandbox === "read-only";
  const riskActionRequired = args.requiredGates.includes("risk-gate") && !readOnlyReviewRiskEvaluation;
  let riskApproval = null;
  let approvedCodexBin = null;
  let approvedCodexExecutor = null;
  let approvedCodexEnvironment = null;
  let riskContext = null;
  let approvalBlocked = riskActionRequired;
  let capabilityBlocked = preflightResult.capabilityMissing.length > 0;
  if (preflightResult.failures.length === 0 && args.mode === "review") {
    args.reviewState = preflightResult.state;
    args.missingReviewSkills = [...preflightResult.capabilityMissing];
  }
  if (preflightResult.failures.length === 0) {
    const prompt = buildPrompt(args, preflightResult.state, preflightResult.promptPath, preflightResult.compactProfile);
    // Only independent, read-only checks with a concrete target can still run.
    if (capabilityBlocked && readOnlyReviewRiskEvaluation && args.diffFiles?.size &&
        preflightResult.capabilityMissing.every(gate => args.additionalRequiredGates.includes(gate))) {
      capabilityBlocked = false;
    }
    if (riskActionRequired) {
      riskApproval = evaluateRiskApproval(args, preflightResult.state, preflightResult.compactProfile, prompt);
      approvalBlocked = riskApproval.status !== "approved";
    }
    command = `${args.codexBin} exec --sandbox ${args.sandbox} --output-schema ${args.resultSchema} --output-last-message <temporary-json> <stdin-prompt>`;
    if (args.dryRun && capabilityBlocked) {
      preflightResult.warnings.push(`Unavailable: ${preflightResult.capabilityMissing.join(", ")}. ${capabilityGuidance(preflightResult.state, preflightResult.capabilityMissing)}`);
    }
    if (!args.dryRun) {
      if (approvalBlocked) {
        const rejected = riskApproval?.status === "rejected";
        const stop = runnerObservedStop(args, preflightResult.compactProfile, {
          status: "risk_gate",
          details: rejected ? riskApproval.rejection_reasons : ["risk-gate requires exact specific-action approval before execution"],
          missing: ["specific_action_approval"],
          nextAction: rejected ? "replace the rejected approval with an exact authority approval for this request" : "obtain approval for the exact risk-gated request emitted in this Envelope",
          responseMarkdown: rejected
            ? "Codex runner rejected the supplied approval and stopped before execution.\n"
            : "Codex runner emitted an exact approval request and stopped before execution.\n",
          riskApproval,
        });
        envelopeRecord = stop.record;
        publication = publishOutput(args, stop.responseMarkdown, stop.record, { inspectDomainOutput: false });
      } else if (capabilityBlocked) {
        const missing = preflightResult.capabilityMissing.map((capability) => `selected capability ${capability}`);
        const stop = runnerObservedStop(args, preflightResult.compactProfile, {
          status: "capability_missing",
          details: missing.map((item) => `${item} is unavailable in the installed profile`),
          missing,
          nextAction: capabilityGuidance(preflightResult.state, preflightResult.capabilityMissing),
          responseMarkdown: `This ${args.mode} run did not start. It requires ${preflightResult.capabilityMissing.join(", ")}, unavailable in the current selection. You can continue independent work separately with the current setup. No settings were changed.\n`,
          riskApproval,
        });
        envelopeRecord = stop.record;
        publication = publishOutput(args, stop.responseMarkdown, stop.record, { inspectDomainOutput: false });
      } else {
        let spawnPrompt = prompt;
        if (riskActionRequired) {
          spawnPrompt = buildPrompt(args, preflightResult.state, preflightResult.promptPath, preflightResult.compactProfile);
          const rereadApproval = evaluateRiskApproval(args, preflightResult.state, preflightResult.compactProfile, spawnPrompt);
          if (rereadApproval.status !== "approved" || canonicalRiskDigest(rereadApproval.request) !== canonicalRiskDigest(riskApproval.request)) {
            riskApproval = {
              ...rereadApproval,
              status: "rejected",
              execution_status: "not_executed",
              approval_file_sha256: null,
              rendered_invocation_sha256: null,
              rejection_reasons: rereadApproval.status === "approved"
                ? ["risk action, repository, prompt, or approval changed immediately before execution"]
                : rereadApproval.rejection_reasons,
            };
            approvalBlocked = true;
            const stop = runnerObservedStop(args, preflightResult.compactProfile, {
              status: "risk_gate",
              details: riskApproval.rejection_reasons,
              missing: ["specific_action_approval"],
              nextAction: "issue a new exact approval for the current request",
              responseMarkdown: "Codex runner detected approval-context drift and stopped before execution.\n",
              riskApproval,
            });
            envelopeRecord = stop.record;
            publication = publishOutput(args, stop.responseMarkdown, stop.record, { inspectDomainOutput: false });
          } else {
            let finalExecutor;
            let finalEnvironment;
            try {
              finalExecutor = { ...resolveRiskCodexExecutor(args.codexBin, args.target), output_path: args.output, candidate_network_access: "disabled" };
              finalEnvironment = resolveRiskExecutionEnvironment();
              verifyRiskCodexExecutor(finalExecutor);
            } catch (error) {
              finalExecutor = { error: error.message };
            }
            if (canonicalRiskDigest(finalExecutor) !== canonicalRiskDigest(rereadApproval.request.invocation.executor)
              || canonicalRiskDigest(finalEnvironment?.policy) !== canonicalRiskDigest(rereadApproval.request.invocation.environment)) {
              riskApproval = {
                ...rereadApproval,
                status: "rejected",
                execution_status: "not_executed",
                approval_file_sha256: null,
                rendered_invocation_sha256: null,
                rejection_reasons: [finalExecutor.error ?? "Codex executable or closed environment identity changed immediately before execution"],
              };
              approvalBlocked = true;
              const stop = runnerObservedStop(args, preflightResult.compactProfile, {
                status: "risk_gate",
                details: riskApproval.rejection_reasons,
                missing: ["specific_action_approval"],
                nextAction: "issue a new exact approval for the current executable identity",
                responseMarkdown: "Codex runner detected executable drift and stopped before execution.\n",
                riskApproval,
              });
              envelopeRecord = stop.record;
              publication = publishOutput(args, stop.responseMarkdown, stop.record, { inspectDomainOutput: false });
            } else {
              approvedCodexBin = finalExecutor.spawn_path;
              approvedCodexExecutor = finalExecutor;
              spawnPrompt = renderApprovedRiskPrompt(spawnPrompt, rereadApproval.request);
              try {
                assertRiskIsolationProvider();
                const createdRiskContext = createRiskWorkspace({
                  target: args.target,
                  request: rereadApproval.request,
                  ignoredRepositoryPaths: [args.output, ".agent-spectrum-kernel/runtime/"],
                });
                try {
                  approvedCodexEnvironment = materializeRiskExecutionEnvironment(finalEnvironment, createdRiskContext.taskRoot);
                  riskContext = createdRiskContext;
                } catch (error) {
                  disposeRiskWorkspace(createdRiskContext);
                  throw error;
                }
              } catch (error) {
                riskApproval = {
                  ...rereadApproval,
                  execution_status: "not_executed",
                  enforcement_status: "not_started",
                  promotion_status: "not_started",
                  workspace_base_sha256: null,
                  delta_sha256: null,
                  observed_effects: [],
                  promoted_paths: [],
                  rendered_invocation_sha256: null,
                  rejection_reasons: [error.message],
                  status: "rejected",
                  approval_file_sha256: null,
                };
                approvalBlocked = true;
                const stop = runnerObservedStop(args, preflightResult.compactProfile, {
                  status: "risk_gate",
                  details: riskApproval.rejection_reasons,
                  missing: ["enforceable_risk_workspace"],
                  nextAction: "supply an enforceable exact filesystem action against a clean repository",
                  responseMarkdown: "Codex runner rejected an unenforceable risk action before execution.\n",
                  riskApproval,
                });
                envelopeRecord = stop.record;
                publication = publishOutput(args, stop.responseMarkdown, stop.record, { inspectDomainOutput: false });
              }
              if (riskContext) riskApproval = {
                ...rereadApproval,
                execution_status: "executed",
                enforcement_status: "isolated",
                promotion_status: "not_started",
                workspace_base_sha256: riskContext.workspace_base_sha256,
                delta_sha256: null,
                observed_effects: [],
                promoted_paths: [],
                rendered_invocation_sha256: `sha256:${hashText(spawnPrompt)}`,
              };
            }
          }
        }
        if (!approvalBlocked) {
          if (!riskActionRequired && args.mode === "implementation" && args.sandbox === "workspace-write"
            && preflightResult.state.selected_skills.includes("traceability-visualization")
            && existsSync(resolve(args.target, ".ask/models/profile.json"))) {
            spawnPrompt += "\nThe managed runner owns model graph refresh after completion. Update in-scope sources only. Do not write the generated graph.\n";
            if (existsSync(resolve(args.target, ".ask/config/project.json"))) {
              spawnPrompt += "Follow traceability-visualization/references/work.md now. Resume relevant questions and record scoped work or a human wait before returning. The runner handles graph history only.\n";
            }
            try { refreshGraph = prepareRunnerGraph(args.target, preflightResult); }
            catch { refreshGraph = () => ({ status: "unavailable" }); }
          }
          codexResult = riskContext
            ? await runCodexInRiskWorkspace(args, spawnPrompt, approvedCodexExecutor, riskContext, approvedCodexEnvironment)
            : runCodex(args, spawnPrompt, approvedCodexBin ?? args.codexBin);
          command = codexResult.command;
        }
        try {
          if (codexResult?.exitCode === 0 && codexResult.finalOutput.trim()) {
            if (riskContext) {
              const audit = auditRiskWorkspace(riskContext);
              const plannedRiskApproval = {
                ...riskApproval,
                enforcement_status: "accepted",
                promotion_status: "promoted",
                delta_sha256: audit.delta_sha256,
                observed_effects: audit.observed_effects,
                promoted_paths: audit.delta.map((change) => change.path),
              };
              const parsed = parseStructuredResult(args, preflightResult.compactProfile, codexResult.finalOutput, { riskApproval: plannedRiskApproval });
              publication = publishOutput(args, parsed.value.response_markdown, parsed.record, {
                promote: (temporaryOutputPath) => beginRiskWorkspacePromotion({
                  ...riskContext,
                  ignored_repository_paths: [...riskContext.ignored_repository_paths, relative(args.target, temporaryOutputPath)],
                }, audit),
              });
              sensorResult = publication.sensorResult;
              if (!publication.published) throw new Error("risk-action output rejected by sensors before promotion");
              riskApproval = plannedRiskApproval;
              envelopeRecord = parsed.record;
              structuredError = publication.cleanupError;
            } else {
              const parsed = parseStructuredResult(args, preflightResult.compactProfile, codexResult.finalOutput, { riskApproval });
              envelopeRecord = parsed.record;
              publication = publishOutput(args, parsed.value.response_markdown, parsed.record);
              sensorResult = publication.sensorResult;
              if (args.mode === "review" && publication.published) {
                args.reviewResults = reportedReviewResults(parsed.value.response_markdown, args.reviewRoute);
              }
            }
          }
        } catch (error) {
          structuredError = error.message;
          sensorResult = error.sensorResult ?? sensorResult;
          if (riskContext && riskApproval.promotion_status !== "promoted") {
            riskApproval = {
              ...riskApproval,
              enforcement_status: "rejected",
              promotion_status: "rejected",
              delta_sha256: null,
              observed_effects: [],
              promoted_paths: [],
            };
            const stop = runnerObservedStop(args, preflightResult.compactProfile, {
              status: "blocked",
              details: [structuredError],
              missing: ["accepted_scoped_delta"],
              nextAction: "discard the isolated action and issue a new exact request after correcting its runtime behavior",
              responseMarkdown: error.rollback_failed
                ? `Codex runner rejected the isolated risk-action result, but rollback is incomplete. Recovery material: ${error.recovery_path}. Remaining paths: ${(error.remaining_paths ?? []).join(", ")}.\n`
                : "Codex runner rejected the isolated risk-action result; no promoted changes remain.\n",
              riskApproval,
            });
            envelopeRecord = stop.record;
          }
        } finally {
          if (codexResult?.temporaryOutputPath && existsSync(codexResult.temporaryOutputPath)) unlinkSync(codexResult.temporaryOutputPath);
          if (riskContext) disposeRiskWorkspace(riskContext);
        }
      }
    }
  }
  const normalized = resultStatus({ preflightResult, codexResult, sensorResult, dryRun: args.dryRun, approvalBlocked, capabilityBlocked, record: envelopeRecord, published: publication?.published === true, structuredError });
  let modelGraph;
  if (refreshGraph && normalized.status === "executed" && envelopeRecord.envelope.stop_reason.status === "completed") {
    try { modelGraph = refreshGraph(); }
    catch { modelGraph = { status: "unavailable" }; }
    if (modelGraph.status === "unavailable") {
      preflightResult.warnings.push("Model graph unavailable. Use --check-graph and inspect model-graph.json for edits or concurrent updates. Check .ask/models/profile.json and the managed installation.");
    }
  }
  const preflightPassed = preflightResult.failures.length === 0;
  const report = {
    status: normalized.status,
    ...(modelGraph && { model_graph: modelGraph }),
    evidence_level: normalized.evidenceLevel,
    mode: args.mode,
    sandbox: args.sandbox,
    command,
    output_path: publication?.published ? args.output : null,
    sensor_status: sensorResult?.status ?? null,
    execution_envelope_record: envelopeRecord ? {
      ...envelopeRecord,
      persisted: publication?.published === true,
      logical_path: publication?.persistence?.logicalPath ?? null,
      record_file_sha256: publication?.persistence?.digest ?? null,
    } : null,
    execution_evidence: {
      ...(args.reviewResults && { review_results: args.reviewResults }),
      requested_contracts: {
        profile_id: preflightResult.compactProfile?.profile_id ?? null,
        contracts: preflightResult.compactProfile?.requested_contracts ?? [],
      },
      required_gates: {
        evidence_level: preflightPassed ? args.gateEvidenceLevel : "none",
        gates: args.requiredGates,
        observed_signals: args.observedSignals,
        ...(args.reviewObservation && { review_observation: args.reviewObservation }),
        ...(args.mode === "review" && args.diffDigest && { reviewed_diff: { range: args.diffRange, sha256: args.diffDigest } }),
        additional_gates: args.additionalRequiredGates,
        missing_evidence: [
          ...(!preflightPassed || !args.gatesObserved ? ["required_gate_observation"] : []),
          ...(approvalBlocked ? ["specific_action_approval"] : []),
          ...(args.missingReviewSkills ?? preflightResult.capabilityMissing).map((capability) => `capability:${capability}`),
        ],
        detail: !args.gatesObserved
          ? "Task-specific required-gate classification was not observed; baseline and conditional final gates do not substitute for that observation."
          : approvalBlocked
            ? "risk-gate is required and specific-action approval is not available."
            : args.mode === "review"
              ? args.observedSignals.length > 0
                ? "Additional review gates were derived from exact observed signals in the canonical registry."
                : "Review classification was observed and found no signal-selected additional gate."
              : "Required gates were derived from the managed prompt contract or explicit task classification.",
      },
      projected_contracts: {
        evidence_level: preflightPassed ? "projected" : "none",
        prompt: `.agents/prompts/${args.prompt}`,
        canonical_revision: preflightResult.compactProfile?.canonical_revision ?? null,
      },
      runtime_detected_profile: {
        evidence_level: preflightPassed ? "runtime_detected" : "none",
        detail: preflightPassed
          ? "The managed runner loaded the generated prompt/profile into the invocation context."
          : "The managed compact profile was not loaded because preflight failed.",
      },
      runtime_loaded_contracts: {
        evidence_level: "none",
        contracts: [],
        missing_evidence: ["runtime_contract_load"],
        detail: "Codex-controlled canonical Skill and contract loading is not observable.",
      },
      applied_output_contracts: {
        evidence_level: sensorResult?.exitCode === 0 && sensorResult?.status === "pass" ? "executed" : "none",
        evidence_scope: "Required output sections inspected by ask-sensors only.",
        detail: sensorResult
          ? `ask-sensors status=${sensorResult.status}, exit=${sensorResult.exitCode}`
          : "No Codex output was evaluated against the requested output contract.",
      },
      workflow_contract_application: {
        evidence_level: "none",
        missing_evidence: ["workflow_contract_application"],
        detail: "Output inspection does not expose whether Codex applied the requested workflow contract.",
      },
      risk_approval_contract_application: {
        evidence_level: riskApproval ? (riskApproval.promotion_status === "promoted" ? "executed" : "runtime_detected") : "none",
        missing_evidence: riskApproval ? [] : ["risk_approval_contract_application"],
        detail: riskApproval
          ? `Runner-owned exact approval state=${riskApproval.status}, execution=${riskApproval.execution_status}, enforcement=${riskApproval.enforcement_status}, promotion=${riskApproval.promotion_status}.`
          : "No runner-owned risk action was selected for exact approval evaluation.",
      },
      verification_contract_application: {
        evidence_level: "none",
        missing_evidence: ["verification_contract_application"],
        detail: "Output inspection distinguishes reported evidence but does not prove that the verification workflow was applied.",
      },
    },
    failures: [...preflightResult.failures, ...(codexResult?.error ? [`codex exec could not start: ${codexResult.error}`] : []), ...(codexResult && codexResult.exitCode !== null && codexResult.exitCode !== 0 ? [`codex exec exited ${codexResult.exitCode}`] : []), ...(structuredError ? [structuredError] : []), ...(sensorResult && (sensorResult.exitCode !== 0 || sensorResult.status !== "pass") ? [`ask-sensors rejected output: status=${sensorResult.status}, exit=${sensorResult.exitCode}`] : [])],
    warnings: preflightResult.warnings,
    boundary: "File projection and ask-sensors output checks do not prove business correctness, product readiness, or no regression.",
  };
  const normalizedEventSchemaPath = resolve(args.target, "scripts/adapter-runtime-event.schema.json");
  report.normalized_adapter_event = existsSync(normalizedEventSchemaPath)
    ? mapCodexRunnerResult(report, { schemaPath: normalizedEventSchemaPath })
    : null;
  report.metrics_collection = await recordCodexRunnerBoundary(report, {
    projectRoot: args.target, attempted: !args.dryRun && codexResult !== null,
    boundary: { ...metricsBoundary, occurred_at: new Date().toISOString() },
  });
  printResult(report, args.json, args.diagnosticEnvelope);
  process.exit(normalized.status === "executed" ? 0 : normalized.status === "execution_failed" ? 1 : 2);
} catch (error) {
  console.error(`codex-exec-runner failed: ${terminalLine(error.message)}`);
  process.exit(1);
}
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === RUNNING_RUNNER_PATH) await main();
