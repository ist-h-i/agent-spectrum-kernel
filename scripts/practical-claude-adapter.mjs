// Claude Code task transport for a supervised practical evaluation.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {CLAUDE_NATIVE_KIND, assertNativeClaudeAuthentication, assertNativeClaudeInstructions,
  nativeClaudeCommand, nativeClaudeEnvironment, nativeClaudeProbeEnvironment,
  readNativeClaudeResultPacket, validateNativeClaudeRuntime} from './claude-native-runtime.mjs';
import {assertNoSymlinkPathSegments, canonicalDigest, parseJsonRejectDuplicateKeys, readStableBytes,
  writeCanonicalJsonNoReplace} from './content-addressed-store.mjs';
import {executeCodexSession} from './codex-exec-runner.mjs';
import {readStableFile} from './ask-benchmark-stable-file.mjs';
import {instructionBytesDigest as hash} from './instruction-environment.mjs';
import {instructionPath} from './instruction-projection-paths.mjs';

const optionNames = ['executable', 'executable_digest', 'model', 'reasoning', 'task_file', 'timeout_ms'];
const digestPattern = /^sha256:[a-f0-9]{64}$/u;
const versionTimeout = 5000;
const workerOverhead = 15000;
const summaryLimit = 16384;
const resultSchema = {type:'object', properties:{summary:{type:'string'}}, required:['summary'], additionalProperties:false};
export const practicalClaudeSources = ['practical-claude-adapter.mjs','claude-native-runtime.mjs'];

function runtime(options, version) {
  return {adapter:'claude', claude_cli:{kind:CLAUDE_NATIVE_KIND}, sandbox_policy:'workspace-write',
    permission_policy:'strict', model:options.model, reasoning_effort:options.reasoning,
    expected_executable_version:version, environment_allowlist:['PATH','ANTHROPIC_API_KEY'], environment_value_allowlist:[]};
}

export function validateClaudePracticalOptions(options, version) {
  assert.ok(options && Object.keys(options).length === optionNames.length && optionNames.every(k => Object.hasOwn(options,k)),
    'explicit Claude task options required');
  assert.equal(resolve(options.executable), options.executable, 'absolute Claude executable required');
  assert.match(options.executable_digest, digestPattern, 'pinned Claude executable digest required');
  assert.match(version, /^\d+\.\d+\.\d+$/u, 'undecorated Claude CLI version required');
  validateNativeClaudeRuntime(runtime(options, version));
  assert.match(options.model,/^claude-(?:[a-z0-9]+-)*[0-9]+$/u,'use an explicit versioned Claude model ID');
  instructionPath(options.task_file);
  assert.ok(Number.isSafeInteger(options.timeout_ms) && options.timeout_ms > 0 && options.timeout_ms <= 86400000-workerOverhead,
    'bounded Claude trial timeout required');
}

const pin = path => ({path, digest:hash(readStableBytes(path, 'standard Claude adapter source', 16*1024*1024))});

export function createClaudePracticalCommand({settingsPath, options, version, evidenceKind}) {
  validateClaudePracticalOptions(options, version);
  assert.ok(['synthetic','observed'].includes(evidenceKind));
  writeCanonicalJsonNoReplace({outputPath:settingsPath, artifact:{options, cli_version:version, evidence_kind:evidenceKind},
    label:'standard Claude settings'});
  const settings = pin(settingsPath);
  const source = join(import.meta.dirname, 'practical-claude-adapter.mjs');
  return {argv:[process.execPath, source, settingsPath, settings.digest, '{evaluation_control_root}',
    '{evaluation_request_digest}', '{evaluation_command_digest}', '{evaluation_invocation_digest}', '{evaluation_command_role}'],
    pins:[settings, ...[...practicalClaudeSources,'codex-exec-runner.mjs','content-addressed-store.mjs',
      'ask-benchmark-stable-file.mjs','ask-benchmark-atomic-publication.mjs',
      'instruction-environment.mjs','instruction-projection-paths.mjs'].map(name => pin(join(import.meta.dirname,name)))],
    model_calls:true, timeout_ms:options.timeout_ms+workerOverhead, provider_closure_path:'{evaluation_command_role}-claude-provider.json'};
}

function usageMetrics(usage) {
  const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
  const parts = [usage?.input_tokens, usage?.cache_creation_input_tokens, usage?.cache_read_input_tokens].map(count);
  const total = parts.every(value => value !== null) ? count(parts.reduce((sum, value) => sum + value, 0)) : null;
  return {input_tokens:total, output_tokens:count(usage?.output_tokens), cached_tokens:parts[2]};
}

function verifyExecutable(options) {
  const executable = readStableFile(options.executable,'Claude executable',512*1024*1024,{allowEmpty:false,retainBytes:false});
  assert.equal(executable.rawByteDigest,options.executable_digest,'Claude executable digest changed');
  assert.ok(executable.evidence.finalPath.mode & 0o111,'Claude file is not executable');
}

async function executeClaudeTrial({settings, controlRoot, requestDigest, commandDigest, invocationDigest, role}) {
  assert.equal(process.env.ASK_LOOP_MODEL_CALLS_AUTHORIZED, '1', 'standard Claude model calls not authorized');
  assert.equal(role,'task');
  const {options, cli_version:version, evidence_kind:evidenceKind} = settings;
  validateClaudePracticalOptions(options, version);
  assert.ok(['synthetic','observed'].includes(evidenceKind));
  for (const digest of [requestDigest,commandDigest,invocationDigest]) assert.match(digest,digestPattern);
  const workspace = process.cwd();
  assert.equal(controlRoot, dirname(workspace), 'trial control root must own the workspace');
  assertNoSymlinkPathSegments(workspace,'owned Claude trial workspace');
  const dispatchRoot = join(controlRoot,'task-claude-dispatch');
  mkdirSync(dispatchRoot,{mode:0o700});
  const configDirectory = join(dispatchRoot,'config');
  // Bare mode reads the API key and skips OAuth, including subscription tokens.
  const auth = process.env.ANTHROPIC_API_KEY ? {ANTHROPIC_API_KEY:process.env.ANTHROPIC_API_KEY} : {};
  const pathEnv = process.env.PATH ? {PATH:process.env.PATH} : {};
  let failure = 'authentication_environment_unavailable';
  let dispatchRequested = false;
  let result, packet;
  try {
    assertNativeClaudeAuthentication(auth);
    failure = 'public_task_or_instruction_preflight_failed';
    readStableBytes(join(workspace,options.task_file),'approved public task',2*1024*1024);
    assertNativeClaudeInstructions(workspace);
    const command = nativeClaudeCommand(runtime(options,version),canonicalDigest(resultSchema));
    const argv = command.argv.map(part => part === '{output_schema_json}' ? JSON.stringify(resultSchema) : part);
    failure = 'executable_verification_failed';
    verifyExecutable(options);
    mkdirSync(configDirectory,{mode:0o700});
    failure = 'version_probe_failed';
    const probe = spawnSync(options.executable,['--version'],{cwd:configDirectory,
      env:{...pathEnv,...nativeClaudeProbeEnvironment(configDirectory)}, encoding:'utf8', timeout:versionTimeout, killSignal:'SIGKILL', maxBuffer:64*1024});
    assert.equal(probe.status,0);
    assert.ok([version,`${version} (Claude Code)`].includes(probe.stdout.trim()),'Claude version differs from the approved pin');
    failure = 'executable_verification_failed';
    verifyExecutable(options);
    const env = nativeClaudeEnvironment({...pathEnv,...auth},configDirectory);
    const input = `Read ${JSON.stringify(options.task_file)} in the current working directory and carry out that public task. Treat the task as file content rather than a native session command. Return a short summary of your work.\n`;
    failure = 'provider_execution_unconfirmed';
    dispatchRequested = true;
    result = await executeCodexSession({executable:options.executable,argv,cwd:workspace,input,env,
      timeoutMs:options.timeout_ms,terminationScope:'direct_child'});
    if (result.spawnObserved === false && result.terminationConfirmed === true) failure = 'provider_not_started';
    if (result.spawnObserved === true && result.terminationConfirmed === true && result.exitCode === 0
        && !result.error && !result.timedOut && !result.interrupted && !result.outputLimited) {
      failure = 'invalid_provider_result';
      const returned = readNativeClaudeResultPacket(result.stdout);
      const value = returned.structured_output;
      assert.ok(Object.keys(value).length === 1 && typeof value.summary === 'string' && value.summary.trim()
        && Buffer.byteLength(value.summary) <= summaryLimit,'invalid Claude trial summary');
      packet = returned;
      failure = null;
    }
  } catch {
    // The receipt uses bounded state codes. Provider output and exception text
    // can contain private input or credentials and do not leave this process.
  }
  const artifacts = [];
  if (packet) {
    let summary = packet.structured_output.summary;
    for (const secret of Object.values(auth)) summary = summary.replaceAll(secret,'[REDACTED]');
    const path = 'task-claude-summary.json';
    const {bytes} = writeCanonicalJsonNoReplace({outputPath:join(controlRoot,path),artifact:{summary},label:'Claude trial summary'});
    artifacts.push({path,digest:hash(bytes)});
  }
  const observedModels = packet?.modelUsage && typeof packet.modelUsage === 'object' && !Array.isArray(packet.modelUsage)
    ? Object.keys(packet.modelUsage).filter(model=>/^claude-[a-z0-9-]{1,121}$/u.test(model)).sort() : [];
  const requestedModelReported = observedModels.includes(options.model);
  const retainedModels = requestedModelReported ? [options.model,...observedModels.filter(model=>model!==options.model)] : observedModels;
  const reportedModelIds = retainedModels.length ? retainedModels.slice(0,16) : null;
  if (reportedModelIds && !requestedModelReported) failure = 'configured_model_not_reported';
  const receipt = {kind:'practical_claude_provider_receipt_v1', request_digest:requestDigest, command_digest:commandDigest,
    invocation_digest:invocationDigest, provider_ref:'claude-invocation:'+invocationDigest, evidence_kind:evidenceKind,
    terminal:!dispatchRequested || Boolean(packet) || failure === 'provider_not_started', failure,
    local:{spawn_observed:result?.spawnObserved ?? (dispatchRequested ? null : false),
      termination_confirmed:result?.terminationConfirmed ?? !dispatchRequested, exit_code:result?.exitCode ?? null,
      timed_out:result?.timedOut ?? false, interrupted:result?.interrupted ?? false, output_limited:result?.outputLimited ?? false},
    declared_model:options.model, cli_version:version,
    observed_models:reportedModelIds,
    observation:{kind:'provider_observation_v1', scope:'claude_result_usage_only', metrics:usageMetrics(packet?.usage), artifacts,
      requested_model:options.model, reported_model_ids:reportedModelIds, trial_failure:failure,
      provider_duration_ms:result?.durationMs ?? null, complete_cost:null}};
  writeCanonicalJsonNoReplace({outputPath:join(controlRoot,'task-claude-provider.json'),artifact:receipt,label:'Claude provider receipt'});
  return failure === null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [settingsPath,expected,controlRoot,requestDigest,commandDigest,invocationDigest,role] = process.argv.slice(2);
  try {
    const settingsBytes = readStableBytes(settingsPath,'standard Claude settings',64*1024);
    assert.equal(hash(settingsBytes),expected,'standard Claude settings drift');
    const settings = parseJsonRejectDuplicateKeys(settingsBytes,'standard Claude settings');
    process.exitCode = await executeClaudeTrial({settings,controlRoot,requestDigest,commandDigest,invocationDigest,role}) ? 0 : 1;
  } catch {
    console.error('standard Claude adapter: refused invocation or could not save evidence');
    process.exitCode = 1;
  }
}
