# Lifecycle Artifact Contract

This document is the authoritative responsibility boundary for Requirement, Spec, Work Package, Verification, and Implementation artifacts. Skills and adapters reference this contract; they do not define competing lifecycle fields.

## Naming a model

Use `semantic-id/1` for ASK-managed artifacts. For example, the requirement
`tasks__csv-export--requirement` and the specification
`tasks__csv-export--specification` concern the same responsibility. Connect
them with an explicit upstream reference. A shared name only helps find candidates.

- Write `<domain>__<subject>--<kind>[-<qualifier>]` in at most 96 ASCII characters. Each word starts with a lowercase letter and contains lowercase letters and digits. Separate words with single hyphens. Use numbers only for domain terms such as `oauth2`.
- The ID kind follows `artifact_type`. Use `specification` for `spec`, `implementation-record` for `implementation`, and replace underscores with hyphens for the other types. Examples include `work-package` and `release-readiness`. Keep the type field and validate the pair using `scripts/semantic-id.mjs`.
- Search the current scope and its sources before authoring. Reuse the ID for the same responsibility, even after a title, owner or file change. For distinct responsibilities, pick a specific subject or qualifier such as `rounding`. Each artifact ID is unique within its lifecycle chain.
- Check the combined changes against the latest base. If independent work produced the same record, keep a single verified definition. For conflicting definitions or suspected duplicate responsibilities, resolve the intended scope with the owner before merging. Never append a counter, timestamp or random suffix.

## Core rule: reference plus delta

Every artifact has an `artifact_id`, an `artifact_type`, and zero or more `upstream_refs`. A downstream artifact:

- references the upstream artifact ID and, when useful, a section or field;
- records only fields owned by its stage;
- inherits unchanged upstream values without copying them;
- records a changed upstream assumption, acceptance condition, scope boundary, or proof obligation as an explicit `delta`;
- never converts an unresolved human-owned business decision into a technical assumption;
- omits irrelevant conditional fields instead of writing `not needed`, `none`, or equivalent placeholders.

When a completion, merge, or release claim needs item-level evidence mapping, this contract delegates reference encoding and claim sufficiency to `docs/lifecycle-traceability-contract.md`. `artifact_id` remains the stable logical artifact identity, and `upstream_refs` remains the one canonical dependency field. Trace-enabled artifacts add a separate positive `revision`; their `upstream_refs` entries use structured artifact/item refs with mandatory `observed_revision`. They must not mix those refs with unversioned strings. Stable decision, behavior, acceptance, task, obligation, change, and evidence item IDs do not move field ownership or require a full chain for trivial work.

A bounded inline summary is allowed only when the upstream artifact cannot travel with the downstream artifact. The summary must name its source reference and must not become a second source of truth.

```text
Artifact header:
- Artifact ID:
- Artifact type: requirement | spec | work_package | verification | implementation | compact
- Upstream refs: artifact ID plus optional section/field
- Deltas: target ref, field, previous value, new value, reason, and decision evidence

Conditional trace-enabled header, governed by docs/lifecycle-traceability-contract.md:
- Revision: separate positive integer
- Upstream refs: structured artifact_id / optional item_id / mandatory observed_revision
```

Unversioned `upstream_refs` remain valid only outside a trace-enabled chain. Claim mappings use the structured refs defined by the traceability contract; they do not introduce a second artifact identity or dependency graph. A trace-enabled delta still changes the effective field owned here and records the target artifact ID plus the observed target revision.

For a delta to a Requirement-owned field, `decision evidence` must identify human confirmation or another authoritative business source. If that evidence is absent, stop for a human decision. Contradictory upstream artifacts are not resolved by choosing one silently; record the conflict and stop.

### Effective values and superseding precedence

Resolve a downstream artifact in this order:

1. Resolve each referenced artifact's effective field map, including all of its inherited values and applied deltas.
2. Merge equal effective values from `upstream_refs`; reference order never selects a winner.
3. Treat different effective values for the same field as a conflict.
4. Resolve a conflict only with a delta whose `supersedes_refs` names every conflicting upstream reference. Its `target_ref` and `from` identify the effective value being changed; its `to` becomes the downstream effective value.
5. Apply remaining deltas in listed order, then overlay fields owned by the current artifact. A current owned field that changes an inherited value must equal the corresponding delta `to`.

Because a delta updates the effective field map, later artifacts may form an explicit `A -> B -> C` chain by targeting the immediately preceding artifact. A delta's `from` is checked against the target artifact's effective value, not only its locally owned fields.

## Responsibility table

| Artifact | Owns | Must not recreate |
|---|---|---|
| Requirement Contract | Business reason and decision: actor, object, outcome, responsibility and policy boundaries, success/failure conditions | Technical behavior, task plan, test commands, implementation choices |
| Spec | Observable behavior delta: inputs, outputs, state changes, errors/edges, compatibility, acceptance criteria | Business narrative, executable task packaging, test execution results |
| Work Package | Executable change boundary: allowed/forbidden scope, ordered tasks, dependencies, stop conditions, expected evidence | Requirement rationale, behavior prose, proof results, implementation history |
| Verification Contract | Proof obligations: behavior/regression checks, negative/manual/runtime/measurement evidence, insufficient-evidence and claim gates | Implementation scope, code decisions, executed evidence as if it were the contract |
| Implementation Contract | Implementation-only decisions and record: actual boundary, deviations, discoveries, attempts, evidence references, limitations, handoff | Unchanged Requirement, Spec, Work Package, or Verification content |
| Compact artifact | A localized decision, behavior, scope, proof, and implementation boundary under one artifact identity | Anonymous or non-referenceable shorthand; expanded lifecycle prose |

## Requirement Contract

Required fields:

```text
- Artifact ID
- Why the change is needed
- Business actor
- Business object
- Desired outcome
- Responsibility boundary
- Policy boundary
- Success condition
- Failure condition
```

Conditional fields, included only when present:

```text
- Unresolved human decisions
- Domain-rule constraints and source IDs
- Non-goals that protect the business boundary
- Evidence status for disputed or indirect inputs
```

An unresolved human decision remains unresolved. Its absence from a later artifact is not approval.

When a lifecycle artifact records the truth strength of a claim, it uses `ask.claim-evidence-status@1.0.0`. Artifact type, delta precedence, ownership, completion, and superseding state remain lifecycle semantics and are not claim statuses.

## Spec

Required fields:

```text
- Artifact ID
- Upstream refs, when an upstream artifact exists
- Observable behavior delta from the current system
- Acceptance criteria
```

Conditional fields:

```text
- Inputs and outputs
- State changes
- Error cases and edge cases
- Compatibility constraints
- Security, privacy, or performance behavior that callers can observe
- Explicit deltas to upstream assumptions or acceptance conditions
```

The Spec may use a bounded Requirement summary only to disambiguate behavior. It does not restate why the business wants the change.

## Work Package

Required fields:

```text
- Artifact ID
- Upstream refs
- Allowed scope
- Forbidden scope
- Ordered implementation tasks
- Dependencies
- Stop conditions
- Expected implementation and verification evidence
```

Conditional fields:

```text
- Likely files/modules with evidence status
- Required review or risk gates
- Applicable domain, engineering, verification, or architecture memory IDs
- Explicit deltas to upstream scope or acceptance conditions
```

The Work Package is executable only when required business and design decisions are resolved. It packages work; it does not make those decisions.

When current epic-admission policy requires multiple packages, `docs/epic-admission-work-package-plan-contract.md` governs the optional control-plane aggregate. A Work Package Plan contains Work Package-owned projections plus typed plan-local topology. Each entry retains lifecycle `dependencies` for free-form or external prerequisites; its separate `depends_on_package_ids` field carries only plan-local DAG edges. `projectWorkPackagePlanEntryToLifecycleArtifact` maps the owned scope, tasks, dependencies, stops, and evidence expectations into this contract's Work Package shape, and the `work-package-plan-projection` lifecycle fixture plus repository validation guard that mapping. The aggregate is not a new lifecycle stage, does not own acceptance meaning, and does not prove implementation approval, verification, review, or merge readiness.

## Verification proof path selection

When verification applies before an implementation completion claim,
`ask.verification-proof-policy@1.0.0` selects exactly one `compact_proof` or
`formal_verification_contract` path. The canonical closed eligibility facts,
formal triggers, record shapes, and transition constraints live only in
`schemas/verification-proof-policy.schema.json`; their responsibility and
meaning are documented in `docs/verification-proof-policy-contract.md`.

Compact Proof is a Verification-stage artifact for one evidenced localized
completion. It is not the generic lifecycle artifact whose `artifact_type` is
`compact`, the localized no-claim trace exemption, or the Codex compact runtime
profile. It cannot support merge, release, or another claim protected by a
formal trigger. Missing or ambiguous compact eligibility selects the formal
path.

The only path transition is compact to formal. Upgrade retains prior executed
evidence references, while the formal path remains absorbing and supplies any
new obligations. Existing Formal Verification Contract artifacts stay readable
without rewriting. Implementation records reference the selected proof
selection/artifact and evidence; they do not copy unchanged proof fields.

## Verification Contract

The following existing shape remains the Formal Verification Contract used by
`formal_verification_contract` selections.

Required fields:

```text
- Artifact ID
- Upstream refs to the behavior, acceptance criteria, or change boundary being proved
- Behavior proof obligations
- Focused checks and required evidence
- Insufficient-evidence conditions
- Evidence required before a completion claim
```

Conditional fields:

```text
- Regression obligations and broader checks
- Negative cases
- Manual or runtime checks
- Benchmark, security, or other measurement methods
- Evidence required before merge or release claims
- Existing coverage and reusable verification-pattern IDs
- Explicit deltas to upstream proof obligations
```

The same Verification Contract is used before and after implementation. Executed commands and observations are appended as evidence records that reference it; execution does not replace or redefine the contract.

## Implementation Contract

At entry, create only the header, upstream references, and implementation decisions that are not already fixed upstream. During and after implementation, append the implementation record.

Required completion fields:

```text
- Artifact ID
- Upstream refs
- Actual files/components and change boundary
- Verification attempted
- Evidence references
- Handoff state
```

Conditional fields:

```text
- Change class
- Implementation decisions not fixed upstream
- Deviations from the Work Package, Spec, or Verification Contract
- Newly discovered assumptions, risks, or blockers
- Remaining limitations
- Explicit deltas; approved when they alter an upstream contract
```

Do not copy goal, non-goals, expected behavior, acceptance criteria, allowed/forbidden scope, or proof obligations when upstream references already provide them.

For structural changes, use the existing implementation-decision and actual-boundary fields for a concise before/after, current structural need, and expected maintenance/investigation effect. Record change-obsoleted paths, state, or configuration retired or retained for a current compatibility/rollout reason with a retirement condition. This is conditional content, not a new lifecycle field, artifact, or report; reference decisions already owned upstream.

### Completion for implementation and refactoring

Reference the selected Compact Proof or Formal Verification Contract alongside the executed evidence. Keep new debt and prevention candidates local. Use a selected `improvement-ledger` only for explicitly authorized knowledge promotion. Rule or check conversion needs its own scope.

When the project has adopted a trusted root `.ask/models/profile.json` and selected `traceability-visualization`, follow that skill's development graph procedure. Maintain affected model references, tests and code together within scope. Refresh once after successful verification of ordinary writable work. Let the managed runner do it when it owns refresh. Skip graph writes on review, read-only, stopped, failed and scoped risk runs.

## Missing and compact paths

Missing upstream artifacts do not force synthetic reconstruction. Produce the smallest artifact required by the current task and set `upstream_refs` only for artifacts that exist.

The generic compact lifecycle path below combines localized lifecycle
boundaries. It does not select `compact_proof`; verification proof-path
selection is governed separately by `ask.verification-proof-policy@1.0.0`.

For trivial or localized work, one compact artifact may carry multiple boundaries if it keeps them distinguishable. It remains a referenceable artifact and follows the same identity and delta rules:

```text
Compact artifact:
- Artifact ID:
- Artifact type: compact
- Upstream refs:
- Boundaries:
  - Decision: requested outcome or source reference
  - Behavior delta:
  - Allowed scope:
  - Forbidden scope:
  - Proof obligation:
  - Evidence:
  - Implementation decisions: optional
- Deltas: [] or explicit delta records
```

Later Verification or Implementation artifacts may reference the compact artifact ID. Do not create empty lifecycle artifacts merely to complete the chain.

## Conflict and stop rules

Stop and report the conflicting references when:

- two upstream artifacts specify incompatible values without an explicit superseding delta;
- a Requirement-owned field changes without authoritative decision evidence;
- acceptance criteria, scope, or proof obligations change without a delta;
- the Work Package depends on an unresolved business or design decision;
- required completion evidence cannot satisfy the Verification Contract.

## Canonical chain

```text
Requirement Contract (business decision)
  -> Spec (observable behavior delta)
  -> Work Package (executable change boundary)
  -> Verification proof selected by ask.verification-proof-policy@1.0.0
       -> Compact Proof (localized completion only), or
       -> Formal Verification Contract (proof obligations; reusable before/after implementation)
  -> Implementation Contract (implementation-only decisions, record, and evidence refs)
```

Design artifacts may sit between Requirement and Work Package or Spec and Work Package. They follow the same reference-plus-delta rule.

Review and Release Readiness do not redefine these lifecycle fields. They consume stable refs under `docs/lifecycle-traceability-contract.md` to map merge or release claims to the exact current acceptance, evidence, blocker, accepted-risk, approval, and rollback items that matter.
