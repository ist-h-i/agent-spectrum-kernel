# Canonical ASK / Adapter Runtime Boundary Contract

This contract defines the ownership boundary between canonical Agent Spectrum Kernel semantics and capability-specific runtime projections. It is the source of truth for the adapter profile schema; Claude and Codex renderers consume it instead of defining independent workflow meaning.

## Boundary invariant

Canonical ASK owns what a workflow, gate, evidence state, stop, approval, artifact, trace, and normalized event means. An adapter owns how those semantics are discovered, rendered, executed, enforced, and observed in one runtime.

An adapter may produce a different internal trace, use different orchestration, or omit an unsupported surface. It must not:

- copy and independently maintain canonical workflow procedures;
- replace canonical risk, evidence, approval, stop, lifecycle, traceability, or event semantics;
- infer runtime support from projected files alone;
- emulate an unsupported capability with prose;
- embed a current model name as a canonical workflow dependency;
- upgrade a claim when runtime or load evidence is missing.

## Field ownership

| Concern | Canonical ASK owns | Adapter runtime owns |
|---|---|---|
| Workflow meaning | Applicability signals, contracts, gates, lifecycle semantics, normalized output meaning | Discovery surfaces, invocation entry points, orchestration mechanism |
| Risk and approval | Risk classes, approval-required actions, stop semantics | Sandbox, permission, hook, and manual enforcement surfaces |
| Evidence | `ask.claim-evidence-status@1.0.0`, claim sufficiency, formal-audit triggers, downgrade requirement | Detection probes, runtime observations, evidence locators, deterministic projection of the selected inline/formal mode |
| Rendering | Required semantics and canonical revision | Renderer identity, deterministic inputs, output roots, asset kinds |
| Generated assets | Provenance and drift requirements | Managed paths, ownership, install/update/rollback/detach implementation |
| Events and privacy | Normalized event meaning and prohibited claim upgrades | Collector path, local storage mode, unavailable events, adapter-specific health reporting |
| Optimization | Correctness, risk, evidence, and approval invariants | Effort, context/tool budget, agent count, retry, fallback, and output detail |

Canonical sources include `AGENTS.md`, canonical `skills/*/SKILL.md`, `docs/*-contract.md`, and canonical schemas. Generated adapter assets are projections, never competing normative sources.

## Adapter runtime profile

`schemas/adapter-runtime-profile.schema.json` is the portable profile contract. A profile records:

- canonical contract revision and source digest;
- adapter identity without a model dependency;
- capability support and evidence as separate axes;
- the claim downgrade required by the available evidence;
- adapter-owned rendering inputs and output ownership;
- managed-asset lifecycle and drift policy;
- privacy and normalized-event boundaries.

### Canonical source digest

`source_paths` contains normalized, repository-relative canonical ASK files only. Paths are unique, lexicographically sorted, and may not be absolute, contain `..`, traverse a symlink, point into `adapters/`, or escape the repository root. Every path must exist.

Canonical serialization is byte-preserving and deterministic. For each sorted path, append these bytes to one SHA-256 input stream:

```text
UTF8(path) + NUL + UTF8(raw_byte_length) + NUL + raw_file_bytes + NUL
```

The stored form is `sha256:<64 lowercase hex>`. Validation recalculates the digest from the current canonical files. A missing path, non-canonical path, unsafe path, or digest mismatch is drift and fails validation.

### Capability support

| Status | Meaning |
|---|---|
| `supported` | The adapter implements the capability at the stated evidence level. |
| `partial` | Only a named subset is implemented; limitations and a safe downgrade are required. |
| `unsupported` | The adapter does not implement the capability. It must not be emulated. |
| `unknown` | Available evidence cannot establish whether the capability is implemented. |

### Evidence level

Evidence level is monotonic and never inferred from a stronger-looking support label:

```text
none < projected < runtime_detected < executed < behavior_verified
```

- `projected`: deterministic assets or configuration exist.
- `runtime_detected`: a runtime-local probe detected the projected surface.
- `executed`: the runtime exercised the surface in a bounded run; this is runtime-observed evidence, not correctness proof.
- `behavior_verified`: a fixture or check behaviorally evidenced the stated capability.

These are the canonical machine values established by #157. “Detected”, “runtime-observed”, and “behaviorally evidenced” in architecture prose map to `runtime_detected`, `executed`, and `behavior_verified`; adapters must not introduce aliases as competing schema values.

Projection is not detection, detection is not execution, and execution is not behavioral correctness.

Every non-`none` capability evidence reference is a typed result reference with `record_id`, `evidence_kind`, `artifact_ref`, `result`, `evidence_level`, and `artifact_digest`. Evidence artifacts conform to `schemas/adapter-runtime-evidence.schema.json`, use the same SHA-256 form, must exist inside the validation root, and contain a unique matching record for the same adapter and capability. The record binds its observed inputs with the canonical path-set serialization above.

Evidence kind is fixed by level:

| Evidence level | Required result kind |
|---|---|
| `projected` | `projection_manifest` |
| `runtime_detected` | `runtime_probe_result` |
| `executed` | `bounded_run_result` |
| `behavior_verified` | `capability_fixture_result` |

Implementation source alone is not an `executed` result. Missing, failed, stale, wrong-kind, wrong-capability, or digest-mismatched evidence cannot raise a capability level.

`runtime_probe_result`, `bounded_run_result`, and `capability_fixture_result` additionally bind a verifier path, registered fixture ID, target paths, expected result, actual result, and exit status. Verifier and target paths must also be present in `observed_paths`, so their bytes participate in `subject_digest`. A passing string in a checked-in artifact is insufficient: the repository validator must recognize and execute the named verifier fixture. Unknown fixture IDs fail closed. Profiles in this revision intentionally remain at `projected` unless such a verifier is registered.

### Required downgrade

The profile must preserve the strongest claim allowed by both axes:

| Condition | Required downgrade behavior |
|---|---|
| `unknown` support | `unknown` |
| `unsupported` support | `unsupported` |
| `partial` support | `insufficient_evidence`, `manual_step`, or `omit` |
| `supported` + `none` | `insufficient_evidence` |
| `supported` + `projected` | `claim_projection_only` |
| `supported` + `runtime_detected` | `claim_runtime_detection_only` |
| `supported` + `executed` | `claim_execution_only` |
| `supported` + `behavior_verified` | `claim_behavior_verified` |

Missing repository, diff, skill-load, runtime, or verification evidence remains unavailable or insufficient. Hook or collector failure may lower observability confidence; it must not silently change the engineering decision unless the missing evidence is required for that decision.

### Claim evidence mode

Ordinary implementation, investigation, verification, review, and handoff apply the canonical five claim statuses inline. Installing `evidence-ledger` only makes the capability available. A generated direct trigger selects `formal_ledger` only when `ask.claim-evidence-status@1.0.0` identifies explicit claim audit, multiple material claims, high-stakes readiness, cross-artifact synthesis, or stable claim IDs. Adapters must reject copied status enums, unknown trigger IDs, missing conditional-route bytes, and unconditional ordinary activation.

The derived `claim_evidence_mode` in cross-adapter conformance is a projection oracle, not a new runtime event or lifecycle state. Runtime application remains unavailable until an external adapter run observes it.

## Deterministic rendering contract

A renderer consumes only:

1. the canonical revision and digest named by the profile;
2. the profile itself;
3. explicitly named adapter-owned renderer inputs.

`rendering.renderer_inputs` separates `canonical` and `adapter_owned` inputs. Every entry records a normalized path, semantic role, and SHA-256 digest. `renderer_profile` and `rendering.plan_shaping_options` select the installer plan whose resolved Skill/template/runtime/config closure must exactly match those entries. Plan-shaping options are `skills`, `skip-runtime`, `skip-hooks`, `skip-prompts`, and `skip-command`; they change renderer inputs or projected bytes and therefore participate in the pure projection fingerprint. Canonical input paths are also the exact `canonical_contract.source_paths`; adapter-owned inputs are hashed separately and never folded into canonical ownership. Adapter ID, renderer ID, renderer version, pure plan builder, input closure, and managed-asset projection are one registry entry; aliases or independent parallel resolvers are invalid.

The deterministic boundary ends at the pure source projection plan. Applying that plan to a target is state-dependent. `force`, previous state, target partial-file state, and whether stale ownership is pruned affect lifecycle application rather than source projection bytes. The plan builder receives the selected profile, plan-shaping options, previous state, and prune policy and returns both `projected_managed_assets` and the post-apply `actual_installed_inventory`. Without prune, the latter includes retained stale ownership from the previous state.

Applied provenance records CLI options, source revision, previous managed-state digest, the managed subset digest for partial files, and the pre-apply target partial-file state digest for settings such as merged hooks. Install state separates `last_applied_provenance` from `last_changed_provenance`: every successful invocation refreshes the former, while only a managed-byte or managed-subset mutation advances the latter. Managed-subset identity covers projected inventory, actual inventory including retained-stale classification, selected Skills/commands/prompts/runtime, and partial ownership. Changing Git revision or target-owned hook state therefore changes persisted application provenance without pretending the pure source plan changed or sacrificing managed-byte idempotency.

For identical inputs it must produce the same managed asset bytes and provenance metadata. Every generated asset records or is covered by:

- `profile_id` and adapter ID;
- canonical revision and source digest;
- renderer ID and renderer version;
- managed path ownership;
- drift policy;
- supported lifecycle operations.

Renderer output may contain tool-native prompts, commands, hooks, permissions, or runner configuration. It may reference canonical contracts but must not fork their normative content. A renderer must fail or report drift when its named canonical digest no longer matches the input source.

### Shared fixed-entry compact profiles

Claude and Codex explicit entries are adapter-rendered compact profiles. `schemas/fixed-entry-profile-registry.json` owns the five mode-to-primary mappings and `schemas/compact-profile-control-map.json` owns the six controls and closed direct-trigger rules. When an entry already fixes implementation, investigation, review, verification, or handoff mode, the rendered profile invokes its primary canonical contract directly and skips `operating-mode-router` and `skill-router`. Review still uses `review-router`: every evaluative review gets one signal-independent `review-ai-quality` baseline, while exact changed-file signals select only additional gates. Decisive signals that remain unknown after task-class selection map directly to their canonical contracts; they are not removed with the upper routers. A selected trigger whose contract is unavailable stops as `capability_missing` and emits a downgrade instead of inferring a substitute. Skipping an upper router does not remove scope, verification, risk, approval, evidence, stop, or output constraints.

Shared adapter runtime profile schema revision `1.2.0` defines `rendering.compact_profiles` for both adapters and requires `canonical_asset_refs`. Each reference is the exact `{asset_type, stable_id, version, record_digest, content_digest}` tuple resolved from the verified #276 registry snapshot. The current candidates are `ask.prompt-policy.compact-controls` and `ask.prompt-template.fixed-entry-semantics`, both at source revision `git:8f85b9bfc0ac315a2f3298471092fb98f76617f7`. Candidate registration is provenance only; it does not activate either Asset or change a portfolio. Claude and Codex plans derive rendered metadata and install-state copies from the same shared fields; those copies are generated provenance, not an independent schema or source of truth. Compact headers bind the profile fingerprint and exact-reference digest, while full exact tuples remain in generated metadata, runtime profiles, and install state.

Each prompt or command body remains self-contained for critical controls because adapter-controlled Skill loading is not guaranteed to be observable. Scope, verification, risk/approval, evidence, missing-evidence, and output fallback text is generated from the typed control map, not hand-maintained in templates. Risk attributes require exact action, risk classification, impact, reversibility, external visibility, safer alternative, preconditions, specific-action approval, and approved-action-only execution. Unknown controls, changed required attributes, general approval, hand-maintained fallback text, unresolved placeholders, and Asset-reference drift fail rendering. Claude project commands and the five plugin entry Skills use Claude-owned templates and headers; Codex prompts use Codex-owned templates and headers. Adapter rendering remains separate even though semantic selection is shared.

The managed runner owns the Execution Envelope transport described by execution__envelope-ownership--adr. `codex exec --output-schema` returns domain Markdown plus closed dynamic control fields; the runner derives fixed route fields from the compact profile, validates the canonical payload, binds one record to the exact profile/revision/fingerprint and response digest, and persists it under runtime-owned storage. Ordinary fixed output uses `sidecar`; protected/handoff output uses `inline_required`; `diagnostic` requires an explicit option. Direct Codex prompts and current Claude paths remain explicit inline compatibility. Prose, sensor status, and normalized events never become control-field authority.

Codex diagnostics keep projection, load, output, and application claims separate:

1. `requested_contracts` lists intent and does not create an evidence level;
2. matching installer state and managed prompt bytes use canonical `evidence_level: projected`;
3. runner-observed prompt/profile detection uses `evidence_level: runtime_detected`; Codex-controlled contract loading remains `evidence_level: none` with missing evidence;
4. task-gate evidence records fixed review gates or explicit caller classification; unobserved classification records missing `required_gate_observation` instead of treating an empty gate list as evidence that no gate applies;
5. a bound record and output accepted by `ask-sensors` use `evidence_level: executed` only for the inspected output contract. Sensor pass records zero verification attempts/passes. Workflow-contract, risk/approval-contract, and verification-contract application remain `evidence_level: none` unless separately observed; the runner's overall `executed` status does not upgrade them.

`ask-doctor --runtime-probe` validates requested metadata, projected bytes, canonical source digests, prompt references, and state consistency only. It reports runtime load, applied-output, workflow, risk/approval, and verification application evidence as unavailable because it does not execute Codex.

`generated_assets.managed_assets` is the static projected inventory for the Profile's declared plan-shaping options. Each entry names a normalized relative path, asset kind, ownership mode (`full_file`, `selected_files`, `partial_file`, or `runtime_directory`), and inventory source. `asset_kinds` and inventory kinds must cover each other. The shared pure plan builder resolves the exact Skill, command, prompt, non-core required asset, runtime file, partial file, and runtime directory set; the validator consumes that same builder. Validation rejects both missing and unexpected static entries and requires the registered inventory source to be a regular, non-symlink file.

Core-owned immutable runtime is a canonical input, not an adapter managed asset. `scripts/json-schema-validation.mjs` is required whenever adapter-owned Execution Envelope transport imports it. `scripts/skill-effectiveness-outcome.mjs` is additionally required when the selected Skill set includes `skill-effectiveness-evaluation`. The core install state must bind the expected `immutable_runtime` kind and canonical hash before adapter writes begin. Adapter plan provenance may list these paths under canonical renderer inputs, but adapter managed inventories, prune, rollback, and detach never claim them. `scripts/execution-envelope.mjs` remains adapter-owned transport runtime.

The applied install state separately records `actual_installed_inventory`. It must exactly cover the state-owned full files, partial files, and runtime directories after application, including retained stale entries only when prune is disabled. Removing a managed partial subset may retain its pre-change value in the rollback snapshot without retaining current lifecycle ownership. Rollback and detach consume this actual state boundary, not the static Profile inventory.

Absolute paths, `..`, non-normalized paths, symlink traversal, and canonical/core-owned targets are forbidden. In particular, adapters cannot own root `AGENTS.md`, `CUSTOM_INSTRUCTIONS.md`, `manifest.json`, canonical `skills/`, canonical `schemas/`, canonical contract documents, or core-owned immutable runtime scripts. Install/update/rollback/detach must use the same inventory boundary.

## Privacy and event boundary

Profiles declare whether event collection is disabled, local opt-in, or locally enabled. External publication remains `disabled` or `approval_required`; a profile cannot silently enable it. Raw prompts and sensitive payload storage are prohibited by this schema. Normalized event schema references identify event meaning, not proof that a collector ran. `local_opt_in` and `local_enabled` require at least one regular, non-symlink schema registered by path and matching `$id` in `schemas/normalized-event-schema-registry.json`.

`schemas/adapter-runtime-event.schema.json` is the shared adapter-neutral event meaning for selected and applied contracts, required and executed gates, approval-required actions, evidence checked/missing, agent activity counters, verification obligations and attempts/results, final-review and executable-handoff obligations, direct stop and knowledge-promotion state, and capability downgrade. `scripts/adapter-runtime-event.mjs` maps the Claude metrics event and Codex runner report into that schema; both runtime outputs include the mapped event and fail if it does not validate. Codex runner events carry fixed review gates or explicitly classified task gates; an absent gate observation is missing evidence rather than proof of an empty gate set. A downgrade records `from` and `to` states containing both `support` and `evidence_level`; semantic validation rejects an increase on either axis, unapproved completion/support, applied contracts without application evidence, support with none or missing application evidence, applied contracts outside the selected set, completion with missing application evidence, approval without approval evidence, and executed gates outside the required set. The schema does not require identical collection paths and never turns event presence into correctness, safety, readiness, or mergeability evidence.

## Conformance and consumers

`docs/fixtures/adapter-runtime-profiles.json` contains representative Claude and Codex profiles, `docs/fixtures/adapter-runtime-evidence.json` contains their typed repository evidence records, and `docs/fixtures/adapter-runtime-bundle.json` binds all common profile projections to one canonical union digest. `node scripts/validate-repo.mjs` checks profile structure, required capability coverage, support/evidence downgrade consistency, provenance, lifecycle ownership, privacy boundaries, and the absence of model-dependent fields.

`docs/fixtures/adapter-cross-conformance.json` applies the same twelve representative scenarios to both projection plans: the original nine plus a direct verification entry, an available triggered secondary contract, and an unavailable triggered contract that must stop as `capability_missing`. `scripts/adapter-cross-conformance.mjs` reads generated Claude and Codex bytes independently, verifies their exact registered Asset binding, derives and schema-validates an adapter event, then compares normalized contract meaning, including derived `inline` versus `formal_ledger` selection. It fails on missing required projected contracts, entry assets, Asset refs, risk/approval/stop controls, claim-contract revision or conditional-route bytes, missing-evidence controls, agent-activity controls, or fail-closed capability behavior. Mutation fixtures remove or alter those surfaces and must fail. It reports `pass_projected`, not behavioral conformance. `scripts/test-adapter-runtime-migration.mjs` verifies all five fixed entries plus installer coexistence, idempotence, profile migration, rollback, pruned shrink, detach isolation, and preservation of non-managed project files inside `.claude/` and `.agents/`.

Projection evidence is profile-scoped. It records `profile_id`, `renderer_profile`, and a profile fingerprint derived from canonical digest, renderer ID/version/profile, plan-shaping options, renderer input digest, and static projected inventory digest. The repository fixtures provide evidence only for their declared default options; a non-default plan must use its own projection fingerprint and cannot reuse that static Profile evidence. Adapter-global evidence must declare a different scope and cannot satisfy a profile projection claim. Registered verifier fixtures bind both their declared verifier path and executable check callback.

The #163 and #164 runtime implementations consume this contract and schema. Adapter-owned renderer or collector fields may be added only through a schema revision; they must not add independent canonical workflow, risk, evidence, lifecycle, traceability, or normalized-event definitions.

## Compatibility rule

Schema additions are backward-compatible only when existing profiles remain valid and existing downgrade behavior is not weakened. Renaming or removing capability IDs, changing downgrade meaning, or changing canonical ownership requires an explicit schema version change and migration guidance. Generated assets remain replaceable projections and must retain rollback and detach paths. The supported dual-runtime path and stop conditions are maintained in `docs/adapter-runtime-migration.md`.

## Historical renderer identity and current delivery

UI skill references are canonical Skill sources alongside their `SKILL.md`.
The selected entry and `references/` files share one inventory for installation,
source hashing and managed-file lifecycle. Shipping them does not imply loading
them for a non-UI task.

Historical Prompt v2 fixture inspection and successor-parent reconstruction
explicitly verify renderer bytes at the frozen rendered archive's source A
(`c508a767f3386dac10180770edf37a67806fbb1b`, tree
`d7d377c1265f0fb47119bfc80a2f3eb9535cf163`). This is distinct from the
older execution-workspace revision; neither identity is rewritten. Missing objects, a different tree, a symbolic-link
renderer or a byte mismatch fail closed. This read-only historical check does
not render a new Prompt, certify the current installer, authorize execution or
change an archived result. The ordinary preregistration loader still validates
the current checkout by default and refuses changed renderer bytes. Current
adapter behavior is verified separately through its projection and installer
tests; frozen protocols, configurations, rendered archives and admission records
are not regenerated to accommodate current delivery changes.
