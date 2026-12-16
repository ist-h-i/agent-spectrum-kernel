export const CLAUDE_RUNTIME_FILES = Object.freeze([
  { name: "ai-metrics-record.mjs", source: "scripts/ai-metrics-record.mjs", target: "scripts/ai-metrics-record.mjs", assetKind: "runner" },
  { name: "ai-metrics-summarize.mjs", source: "scripts/ai-metrics-summarize.mjs", target: "scripts/ai-metrics-summarize.mjs", assetKind: "runner" },
  { name: "ai-ledger-refresh.mjs", source: "scripts/ai-ledger-refresh.mjs", target: "scripts/ai-ledger-refresh.mjs", assetKind: "runner" },
  { name: "execution-envelope.mjs", source: "scripts/execution-envelope.mjs", target: "scripts/execution-envelope.mjs", assetKind: "runner" },
  { name: "adapter-runtime-event.mjs", source: "scripts/adapter-runtime-event.mjs", target: "scripts/adapter-runtime-event.mjs", assetKind: "runner" },
  { name: "observability-paths.mjs", source: "scripts/observability-paths.mjs", target: "scripts/observability-paths.mjs", assetKind: "runner" },
  { name: "claim-evidence-status.mjs", source: "scripts/claim-evidence-status.mjs", target: "scripts/claim-evidence-status.mjs", assetKind: "runner" },
  { name: "execution-envelope.schema.json", source: "schemas/execution-envelope.schema.json", target: "scripts/execution-envelope.schema.json", assetKind: "schemas" },
  { name: "metrics-event.schema.json", source: "schemas/metrics-event.schema.json", target: "scripts/metrics-event.schema.json", assetKind: "schemas" },
  { name: "adapter-runtime-event.schema.json", source: "schemas/adapter-runtime-event.schema.json", target: "scripts/adapter-runtime-event.schema.json", assetKind: "schemas" },
  { name: "codex-risk-action.schema.json", source: "schemas/codex-risk-action.schema.json", target: "scripts/codex-risk-action.schema.json", assetKind: "schemas" },
  { name: "codex-risk-approval-request.schema.json", source: "schemas/codex-risk-approval-request.schema.json", target: "scripts/codex-risk-approval-request.schema.json", assetKind: "schemas" },
  { name: "codex-risk-approval.schema.json", source: "schemas/codex-risk-approval.schema.json", target: "scripts/codex-risk-approval.schema.json", assetKind: "schemas" },
]);

export const CODEX_RUNTIME_FILES = Object.freeze([
  { name: "codex-metrics-collector.mjs", source: "scripts/codex-metrics-collector.mjs", target: "scripts/codex-metrics-collector.mjs", assetKind: "runner" },
  { name: "ai-metrics-record.mjs", source: "scripts/ai-metrics-record.mjs", target: "scripts/ai-metrics-record.mjs", assetKind: "runner" },
  { name: "ai-metrics-summarize.mjs", source: "scripts/ai-metrics-summarize.mjs", target: "scripts/ai-metrics-summarize.mjs", assetKind: "runner" },
  { name: "codex-exec-runner.mjs", source: "scripts/codex-exec-runner.mjs", target: "scripts/codex-exec-runner.mjs", assetKind: "runner" },
  { name: "ask-sensors.mjs", source: "scripts/ask-sensors.mjs", target: "scripts/ask-sensors.mjs", assetKind: "runner" },
  { name: "ask-shared.mjs", source: "scripts/ask-shared.mjs", target: "scripts/ask-shared.mjs", assetKind: "runner" },
  { name: "execution-envelope.mjs", source: "scripts/execution-envelope.mjs", target: "scripts/execution-envelope.mjs", assetKind: "runner" },
  { name: "adapter-runtime-event.mjs", source: "scripts/adapter-runtime-event.mjs", target: "scripts/adapter-runtime-event.mjs", assetKind: "runner" },
  { name: "codex-risk-approval.mjs", source: "scripts/codex-risk-approval.mjs", target: "scripts/codex-risk-approval.mjs", assetKind: "runner" },
  { name: "codex-risk-workspace.mjs", source: "scripts/codex-risk-workspace.mjs", target: "scripts/codex-risk-workspace.mjs", assetKind: "runner" },
  { name: "observability-paths.mjs", source: "scripts/observability-paths.mjs", target: "scripts/observability-paths.mjs", assetKind: "runner" },
  { name: "claim-evidence-status.mjs", source: "scripts/claim-evidence-status.mjs", target: "scripts/claim-evidence-status.mjs", assetKind: "runner" },
  { name: "execution-envelope.schema.json", source: "schemas/execution-envelope.schema.json", target: "scripts/execution-envelope.schema.json", assetKind: "schemas" },
  { name: "execution-envelope-record.schema.json", source: "schemas/execution-envelope-record.schema.json", target: "scripts/execution-envelope-record.schema.json", assetKind: "schemas" },
  { name: "codex-runner-result.schema.json", source: "schemas/codex-runner-result.schema.json", target: "scripts/codex-runner-result.schema.json", assetKind: "schemas" },
  { name: "codex-review-result.schema.json", source: "schemas/codex-review-result.schema.json", target: "scripts/codex-review-result.schema.json", assetKind: "schemas" },
  { name: "metrics-event.schema.json", source: "schemas/metrics-event.schema.json", target: "scripts/metrics-event.schema.json", assetKind: "schemas" },
  { name: "adapter-runtime-event.schema.json", source: "schemas/adapter-runtime-event.schema.json", target: "scripts/adapter-runtime-event.schema.json", assetKind: "schemas" },
  { name: "codex-risk-action.schema.json", source: "schemas/codex-risk-action.schema.json", target: "scripts/codex-risk-action.schema.json", assetKind: "schemas" },
  { name: "codex-risk-approval-request.schema.json", source: "schemas/codex-risk-approval-request.schema.json", target: "scripts/codex-risk-approval-request.schema.json", assetKind: "schemas" },
  { name: "codex-risk-approval.schema.json", source: "schemas/codex-risk-approval.schema.json", target: "scripts/codex-risk-approval.schema.json", assetKind: "schemas" },
]);

export const ADAPTER_RENDERER_METADATA = Object.freeze({
  claude_code: Object.freeze({
    rendererId: "install-claude-adapter",
    rendererVersion: "5",
    installerPath: "scripts/install-claude-adapter.mjs",
  }),
  codex: Object.freeze({
    rendererId: "install-codex-adapter",
    rendererVersion: "9",
    installerPath: "scripts/install-codex-adapter.mjs",
  }),
});

export const ADAPTER_MANAGED_ASSET_REQUIREMENTS = Object.freeze({
  claude_code: Object.freeze([
    { path: ".claude/skills", assetKind: "skills", ownershipMode: "selected_files" },
    { path: ".claude/commands", assetKind: "commands", ownershipMode: "selected_files" },
    { path: ".claude/settings.json", assetKind: "hooks", ownershipMode: "partial_file" },
    ...CLAUDE_RUNTIME_FILES.map((file) => ({ path: file.target, assetKind: file.assetKind, ownershipMode: "full_file" })),
    { path: "docs/ai/observability-config.yml", assetKind: "configuration", ownershipMode: "full_file" },
    { path: "docs/ai/metrics", assetKind: "runtime_data", ownershipMode: "runtime_directory" },
    { path: "docs/ai/reports", assetKind: "runtime_data", ownershipMode: "runtime_directory" },
  ]),
  codex: Object.freeze([
    { path: ".agents/skills", assetKind: "skills", ownershipMode: "selected_files" },
    { path: ".agents/prompts", assetKind: "prompts", ownershipMode: "selected_files" },
    { path: ".agents/commands", assetKind: "commands", ownershipMode: "selected_files" },
    ...CODEX_RUNTIME_FILES.map((file) => ({ path: file.target, assetKind: file.assetKind, ownershipMode: "full_file" })),
  ]),
});
