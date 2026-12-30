# Claude Code Adapter

This adapter projects the core Agent Spectrum Kernel skills into Claude Code without changing the core `skills/` directory design.

Use the project-local adapter when you want short project commands such as `/skill-review` and local hook-based observability in one repository. Use the optional plugin package when the same entry points should be distributed across several projects or a team.

## What This Adapter Installs

The installer can copy:

- selected core skills into `.claude/skills/<skill>/SKILL.md`,
- their supporting files under `references/` and the managed `.claude/rules/ask-reader-output.md` for selections with the new UI or Japanese supplements,
- command templates into `.claude/commands/`,
- managed project hook configuration into `.claude/settings.json`,
- local metrics and ledger runtime scripts into `scripts/`,
- refreshable command references into `docs/`,
- initialize-once project ledger state into `docs/`,
- the local observability config template into `docs/ai/observability-config.yml`.

The copied skills remain a projection of the canonical core skills in this repository. Update by rerunning the installer from a newer checkout of this repository. The default mode is three-way update safe: managed projections and refreshable references are updated only when the target still matches the previous managed hash, unless `--force` is used. Project-owned state and unrelated existing settings are preserved, and adapter-owned hook commands are replaced without duplication.

For [ordinary UI and Japanese requests](../../docs/npm-distribution.md#interfaces-and-japanese-writing), project rules must be enabled in Claude Code. The rule reads the current adapter selection. Files retained after narrowing a profile cannot authorize unselected skills. A local edit or same-name rule conflicts with a normal install. The standalone plugin's fixed entries do not install the project rule or its supporting skills.

Hook source of truth:

- The project adapter writes managed hooks to `.claude/settings.json`.
- It no longer installs `.claude/hooks/hooks.json`.
- A legacy `.claude/hooks/hooks.json` is removed only when it contains adapter-owned hooks.
- Existing unrelated hooks in `.claude/settings.json` are preserved, including local tools with the same script name. The installer recognizes the adapter marker and the specific commands used by older project adapters. Detaching ends ownership of the installed files and hooks.

## Install

Install the core kernel first, then install the Claude adapter:

```bash
node scripts/install-kernel.mjs --target /path/to/adopting-project --merge-agents
node scripts/install-claude-adapter.mjs --target /path/to/adopting-project
```

Useful flags:

```bash
node scripts/install-claude-adapter.mjs --target /path/to/project --dry-run
node scripts/install-claude-adapter.mjs --target /path/to/project --profile daily
node scripts/install-claude-adapter.mjs --target /path/to/project --profile organizational
node scripts/install-claude-adapter.mjs --target /path/to/project --profile implementation
node scripts/install-claude-adapter.mjs --target /path/to/project --profile review
node scripts/install-claude-adapter.mjs --target /path/to/project --skip-hooks
node scripts/install-claude-adapter.mjs --target /path/to/project --skip-runtime
node scripts/install-claude-adapter.mjs --target /path/to/project --check
node scripts/install-claude-adapter.mjs --target /path/to/project --rollback
node scripts/install-claude-adapter.mjs --target /path/to/project --detach
```

The Claude adapter requires `.agent-spectrum-kernel/install-state.json` from the core installer. If the core state is missing, the adapter fails before writing `.claude/`.

The adapter records `.agent-spectrum-kernel/claude-install-state.json` with managed file hashes, generated fixed-entry metadata and exact registered Asset refs, managed hook identifiers, partial-file hashes for `.claude/settings.json`, selected profile, previous successful state, and rollback snapshot. `--prune` removes stale unmodified managed assets. `--detach` removes projected Claude execution surfaces and adapter-owned hooks while preserving metrics, reports, and ledgers by default.

The installer does not enable external publication. It does not create secrets, tokens, webhooks, or cloud telemetry destinations.

## Asset Lifecycle

- The core installer always owns every root immutable contract, independent of selected skills. Claude commands and selected skills declare them as required dependencies but never own or repair them; a missing or stale core contract stops adapter installation and requires a core reinstall. During migration, legacy Claude ownership records for these contracts are dropped without deleting the core-owned files.
- Other managed references such as schemas, README files, and fixed templates are refreshed from the ASK checkout on each install.
- Project-owned state such as `docs/ai/improvement-ledger.md` and `docs/ai/skill-adoption-metrics.md` is initialized only when absent. A later install, including `full` and `observability`, preserves existing content.
- `docs/ai/metrics/` and `docs/ai/reports/` are runtime directories only. The installer creates the directories but does not seed or replace event or report data.
- `--dry-run` labels each planned file operation as `refresh`, `initialize`, or `preserve`; runtime directories are reported separately.

## Profiles

Supported profiles:

| Profile | Installs |
|---|---|
| `daily` | Manifest `daily_delivery` pack: execution and control Skills, without durable knowledge lifecycle Skills. |
| `organizational` | Manifest `organizational_intelligence` pack: all three planes for explicitly authorized knowledge work. |
| `implementation` | Implementation, verification, and handoff commands plus implementation router closure. |
| `investigation` | Investigation, verification, and handoff commands plus bug-investigation router closure. |
| `review` | `/skill-review` for PR and merge review, verification and handoff commands. General routing and release readiness are outside this profile. |
| `observability` | Report, ledger refresh, verification, and handoff commands plus local metrics/evaluation skills. |
| `full` | All manifest skills and all Claude project commands. This is the default. |

Profiles are closed over unconditional command requirements, skill dependencies, managed contract assets, and profile-declared available routes. `spec-driven-development` requires `work-package-compiler`; an advanced override that omits it fails before writes. For example, `implementation` includes routes such as `repository-orientation`, `scope-control`, `application-boundary-architecture`, `grill-design`, `grill-with-docs`, and `planning-with-files`. A conditional fixed-entry route omitted by a bounded projection remains explicit but fail-closed. Durable domain-rule work requires an explicit knowledge-plane profile or advanced override.

Use `daily` for general delivery routing on a new project. The `review` profile omits `skill-router` and `release-readiness-gate`. If either is required, report `capability_missing` and propose `organizational` or an override that retains the existing skills. A PR merge decision cannot stand in for release readiness.

### Fixed entries

`skill-implement.md`, `skill-investigate.md`, `skill-review.md`, `skill-verify.md`, and `skill-handoff.md` are adapter-owned templates rendered from the shared five-entry registry and six-control map. Their mode is already fixed, so they select `controlled-implementation`, `doubt-driven-development`, `review-router`, `test-first-verification`, or `handoff-generation` directly without `operating-mode-router` or `skill-router`. Conditional secondary contracts remain explicit; an unavailable selected contract stops as `capability_missing`. Generated metadata uses adapter runtime profile schema `1.2.0` and retains the two exact candidate Asset tuples from the verified local registry. Registration does not activate a candidate Asset or alter a portfolio.

Use `--skills <csv>` only as an advanced override. The installer fails before writing files if the override omits an unconditional selected-command dependency. Omitted conditional fixed-entry capabilities are recorded as `capability_missing` and stop only if that trigger is selected.

## Installed Skills

The `full` and `organizational` profiles project all skills in `manifest.json`. `daily` projects the smaller manifest-governed daily pack. Other narrow profiles project only their closed task-scope subset. Availability never authorizes a knowledge write: ledger and memory updates remain explicit.

Pack profiles are strict projection boundaries. When changing from `full` or `organizational` to `daily`, rerun with `--prune`; without it the installer fails before writing so excluded Skills cannot remain discoverable. A locally modified excluded Skill makes prune fail and is preserved for manual resolution. Install state derives `selected_planes` and `installed_planes` from actual Skill sets; `--skills` is recorded as `selection_mode: custom`, and `selected_projection_pack` is set only for an exact pack match.

Legacy full workflow projection:

- `operating-mode-router`
- `skill-router`
- `next-best-change-finder`
- `requirement-grill`
- `work-package-compiler`
- `domain-rule-ledger`
- `engineering-pattern-ledger`
- `verification-pattern-ledger`
- `spec-driven-development`
- `controlled-implementation`
- `test-first-verification`
- `doubt-driven-development`
- `handoff-generation`
- `review-router`
- `review-automated-gate`
- `review-ai-quality`
- `review-code-health`
- `review-domain-impact`
- `review-to-rule-compiler`
- `review-finding-compiler`
- `review-architecture-impact`
- `architecture-decision-memory`
- `review-output-quality`
- `review-adversarial-risk`
- `review-final-merge-gate`
- `documentation-knowledge-compiler`
- `evidence-ledger`
- `risk-gate`
- `adr-review`
- `improvement-ledger`
- `skill-adoption-metrics`
- `engineering-capability-evaluation`

Claude Code project skills load from `.claude/skills/<skill-name>/SKILL.md` and can be invoked as `/skill-name`.

For a new [setup plan](../../docs/adoption-setup.md), `daily` is the usual development choice. The standalone installer keeps its existing first-install default of `full`. Check `selected_skills` before each use, including a direct invocation. A missing optional aid does not stop independent work. A missing required skill blocks its dependent outcome until an approved change is applied and verified.

`evidence-ledger` follows the same availability/activation boundary. Ordinary commands apply `ask.claim-evidence-status@1.0.0` inline. A separate formal ledger is selected only when an explicit audit, multiple material claims, high-stakes readiness, cross-artifact synthesis, or stable claim IDs triggers it. Claude commands remain explicit `inline_required` Execution Envelope compatibility because the Stop collector consumes `last_assistant_message`; the project and plugin must not advertise a runner-owned sidecar.

## Project Commands

The project adapter installs local command templates for common daily workflows:

- `/skill-review`: PR or diff review through one `review-ai-quality` baseline, exact-signal additional gates, and `review-final-merge-gate` only when a final decision is requested.
- `/skill-implement`: scoped implementation directly through `controlled-implementation` with verification and risk checks.
- `/skill-investigate`: bug, regression, performance, or unknown-root-cause work through `doubt-driven-development` and verification.
- `/skill-verify`: focused verification and evidence classification before readiness or correctness claims.
- `/skill-handoff`: executable next-task handoff through `handoff-generation`.
- `/skill-report`: local adoption/debt report generation from project-local evidence.
- `/skill-ledger-refresh`: improvement-ledger lifecycle refresh.

Commands route through the existing skill model. They do not bypass `risk-gate`, verification, or evidence requirements.

For non-trivial continuation, handoff, interrupted work, or risk-gated work, `/skill-handoff` may include the bounded resume state from `docs/agent-session-state-contract.md`. The adapter does not require session state for trivial or fully captured simple local tasks.

## Local Observability

Hooks are local-first. They record summarized facts only when a task boundary is available. Missing task boundary is treated as `skip` to avoid event spam.

Default local paths:

```text
docs/ai/observability-config.yml
ask-runtime/metrics/events.jsonl
docs/ai/reports/
```

The logical `ask-runtime/` store resolves under Git metadata (or `.agent-spectrum-kernel/runtime/` outside Git), so read-only workflows do not dirty the engineering working tree. The Stop hook validates the canonical Execution Envelope from `last_assistant_message`; command templates never write metrics directly. Missing, malformed, or invalid results are skipped without changing the engineering decision, while their Stop still closes the current segment so the next task cannot inherit earlier tool events. Runtime-owned session segments keep preceding PostToolUse events and their Stop result in one task. Concurrent same-result project/plugin hooks reuse the just-closed segment only when Claude's transcript append position also matches within a five-second claim; later read-only or conversation-only turns therefore remain separate even when their Envelopes are identical. Boundary state is capped at 128 sessions and 128 KiB, pruned under its process lock, and uses a new generation identity when an evicted session resumes. Before schema revalidation and persistence, free-text references and paths are removed or hashed, path counts are capped at 50 regardless of invalid or oversized config values, canonical review signal IDs are allowlisted from the core registry, and unknown signals are dropped. The runtime omits raw prompts, secrets, customer data, personal data, full file contents, and full command output by default.

Runtime and hook flags:

- `--skip-runtime` does not install local metrics runtime scripts and also skips/removes adapter-owned metrics hooks.
- `--skip-hooks` skips/removes adapter-owned metrics hooks but still installs runtime scripts.
- Plugin hooks resolve their wrapper through `${CLAUDE_PLUGIN_ROOT}/bin/ai-skills-metrics-record` and fail open when the project runtime is absent.

## Project Adapter and Plugin

The project adapter and optional plugin can be combined when a team wants shared plugin entry points and project-local commands/runtime in the same repository.

Operational boundary:

- Project adapter: owns `.claude/skills/`, `.claude/commands/`, `.claude/settings.json` managed hooks, local runtime scripts, and project-local metrics files.
- Plugin: owns plugin-packaged commands/hooks and resolves its metrics wrapper through `CLAUDE_PLUGIN_ROOT`.
- The plugin bundles generated `implement`, `investigate`, `review-pr`, `verify`, and `handoff` fixed entries plus byte-exact claim-evidence contract/schema, formal-ledger Skill, and normalizer projections. Ordinary entry points use inline claim discipline; only a closed trigger activates the bundled formal ledger (`review-pr` uses `high_stakes_readiness`).
- Local metrics recording requires the project runtime. Plugin hooks no-op when the project runtime is not present.
- Project and plugin Stop hooks may coexist: the runtime-owned collector uses deterministic event IDs and idempotent upsert to prevent duplicate local rows.

## GitHub Actions

GitHub Actions support is optional and lives under `adapters/claude-code/github-actions/`. It is a PR-sharing adapter for on-demand `@claude review`, not the default local observability path.
