# Agent Spectrum Kernel Adapter Capability Matrix

Evidence status is based on this repository's Agent Spectrum Kernel files and validation scripts, not on external product claims. Tools without repository adapters are marked `unknown` unless a capability is directly represented here.

Levels:

- `projected`: files, commands, prompts, hooks, or workflow assets are installed or generated.
- `runtime_detected`: local smoke checks can see the installed runtime surface.
- `executed`: a bounded adapter runner executed and captured output, but business correctness is still not proven.
- `behavior_verified`: repository fixtures or local checks verify the stated behavior for this capability.
- `unsupported`: this repository does not implement the capability for the adapter.
- `unknown`: this repository has no current evidence for the capability.

| Capability | Claude Code | Codex | Cursor | Cline | Devin | Kiro |
|---|---|---|---|---|---|---|
| Project-local skill projection | behavior_verified | behavior_verified | unknown | unknown | unknown | unknown |
| Local command templates | behavior_verified | behavior_verified | unknown | unknown | unknown | unknown |
| Baseline-first review route support | projected | projected | unknown | unknown | unknown | unknown |
| Risk-gate preservation | projected | projected | unknown | unknown | unknown | unknown |
| Verification-first workflow support | projected | projected | unknown | unknown | unknown | unknown |
| Evidence-ledger output support | projected | projected | unknown | unknown | unknown | unknown |
| Adapter runtime smoke | behavior_verified | projected | unknown | unknown | unknown | unknown |
| Bounded adapter execution runner | unsupported | behavior_verified | unknown | unknown | unknown | unknown |
| Compact explicit-entry profile rendering | unsupported | behavior_verified | unknown | unknown | unknown | unknown |
| Same-fixture projection conformance | behavior_verified | behavior_verified | unknown | unknown | unknown | unknown |
| Local metrics event recording | behavior_verified | behavior_verified | unknown | unknown | unknown | unknown |
| Hidden telemetry disabled by default | behavior_verified | behavior_verified | unknown | unknown | unknown | unknown |
| External publication disabled by default | behavior_verified | behavior_verified | unknown | unknown | unknown | unknown |
| Upgrade/idempotent project install | behavior_verified | behavior_verified | unknown | unknown | unknown | unknown |
| PR shared review workflow | projected | unsupported | unknown | unknown | unknown | unknown |
| Fork/comment-trigger guardrails | behavior_verified | unsupported | unknown | unknown | unknown | unknown |

## Generic Core Installer

The repository also ships `scripts/install-kernel.mjs`, which supports three-way update-safe projection of the generic core `AGENTS.md`, `CUSTOM_INSTRUCTIONS.md`, `skills/<name>/SKILL.md`, immutable contracts/schemas, and the shared `scripts/json-schema-validation.mjs` plus `scripts/skill-effectiveness-outcome.mjs` runtime into an adopting repository. The two scripts are core-owned `immutable_runtime` assets. Codex-specific `.agents/skills`, prompt, command, and Execution Envelope transport projection is handled separately by `scripts/install-codex-adapter.mjs`; Claude projection is handled by `scripts/install-claude-adapter.mjs`. Both adapters verify required core runtime bytes without adding those paths to adapter ownership. The installers share lifecycle semantics for `--check`, `--dry-run`, `--prune`, `--force`, `--rollback`, and `--detach`.

Adapter install state reports `selected_skills` / `selected_planes` separately from physically discoverable `installed_skills` / `installed_planes`. Routing capability is bounded by the selected set. Pack identity is reported only for an exact set match; custom overrides are labeled `selection_mode: custom`. A missing selected route is `capability_missing`, not permission to infer an unavailable Skill.

## Tool Notes

Claude Code:

- Evidence: `scripts/install-claude-adapter.mjs`, `adapters/claude-code/project/.claude/commands/`, local hooks, runtime scripts, and Pattern B workflow template.
- Behaviorally evidenced: `scripts/test-claude-metrics-collector.mjs` verifies canonical-result collection, write/update, malformed and missing-result skips, duplicate-hook idempotency, persistence failure isolation, privacy exclusions, and a clean read-only Git working tree. This verifies the bounded repository fixture, not invocation by an externally installed Claude runtime.
- Projected-only areas: human setup is still required for copied GitHub Actions, authentication, repository policy, and interpreting review evidence.

Codex:

- Evidence: `scripts/install-codex-adapter.mjs`, `scripts/codex-runtime-profile.mjs`, `scripts/test-codex-runtime-profile.mjs`, `adapters/codex/README.md`, `adapters/codex/prompts/`, `adapters/codex/commands/codex-exec.md`, `manifest.json`, and repository validation.
- Supported areas: the adapter ships no hidden telemetry, webhook, publication, deploy, release, or external notification path by default.
- Behaviorally evidenced boundary: repository fixtures verify deterministic Claude/Codex fixed-entry rendering, exact registered Asset provenance, required fallback controls, upper-router removal, and reduced route depth. Prompt bytes are measured separately and can increase. They do not prove an external runtime loaded a Skill or applied the contract correctly.
- Projected/runtime boundary: risk gates, verification, and evidence outputs remain projected until a run occurs. The runner separately reports requested, projected, compact-profile load, unavailable Skill-load evidence, and applied output-contract evidence; a passing sensor result is not business correctness.
- Local metrics recording: `scripts/test-codex-metrics-collector.mjs` verifies opt-in managed-runner collection, canonical/privacy validation, identity/replay/concurrency, frozen-source delayed capture, Unknown/null aggregation, failure isolation, read-only cleanliness and installed runtime dependencies. See [collector procedure and limits](codex-metrics-collector.md). This is model-free fixture evidence; ordinary conversations, arbitrary CLI sessions, live operation and effectiveness remain unverified.
- Unsupported areas: shared PR workflow and fork/comment-trigger guardrails are not implemented by this adapter. Do not claim them for Codex from this repository evidence.

Cross-adapter boundary:

- `scripts/adapter-cross-conformance.mjs` behaviorally verifies the projection checker itself, independently parses each Adapter's generated bytes, checks exact Asset binding, schema-validates each normalized event, and confirms required contract/entry/control coverage for the same twelve fixtures. Approval/stop, Asset-drift, triggered-secondary, and `capability_missing` mutations fail closed.
- `scripts/adapter-runtime-event.mjs` maps Claude metrics events and Codex runner reports into the common event schema. This verifies the local mapping boundary, not external runtime contract application.
- The resulting adapter evidence level is still `projected`; no checked-in fixture proves that an external Claude or Codex process loaded or applied those contracts.
- Cost, latency, token usage, senior correction effort, and subagent overuse remain `unknown` here and belong to the post-#179 Checkpoint C run in #171.

Cursor, Cline, Devin, Kiro:

- Evidence: no tool-specific adapter exists in this repository.
- Status: capabilities are `unknown` until an adapter contract, projection assets, command entry points, and validation fixtures are added.

## Conformance Rule

If an adapter lacks a required capability, it must downgrade the relevant claim. Examples:

- If review gates cannot be projected, do not claim layered review completeness.
- If the tool cannot prove it is reading the PR head state, return insufficient evidence or mark the review as diff-only.
- If metrics cannot be emitted within the privacy boundary, omit metrics instead of storing raw prompts or sensitive data.
- If risk-gate enforcement is not available, stop before risky action and require manual approval.
