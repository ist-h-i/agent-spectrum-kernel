---
name: refactor-implementation
description: Implement scoped, behavior-preserving refactors with explicit boundaries, regression proof, and evidence.
---

# Refactor Implementation

## Goal

Implement an approved structural improvement while preserving observable behavior.

This skill is for safe refactor execution after a candidate exists. It does not discover refactor candidates, does not create backlog entries, and does not use refactoring as a cover for feature work or architecture rewrites.

## Use when

- A refactor candidate has been approved from `review-code-health`, `improvement-ledger`, review comments, or a human request.
- The user asks to remove duplication, split a large function or class, improve naming, simplify control flow, improve testability, or separate responsibilities.
- The intended change should preserve observable behavior.
- A separate PR is needed for structural cleanup.

## Do not use when

- New behavior is being added. Use `spec-driven-development` or `controlled-implementation`.
- Root cause is unknown. Use `doubt-driven-development`.
- The refactor candidate still needs detection or classification. Use `review-code-health`.
- The item needs backlog, ledger, rule, or check triage before implementation. Use `improvement-ledger`.
- Architecture boundaries, dependency direction, ownership, persistence, public API, schema, UI behavior, or external contracts would change without explicit authorization. Use `application-boundary-architecture` first.
- Regression proof is unavailable or cannot produce sufficient evidence for the affected behavior.

## Process

1. Identify the refactor objective. Start the shared Implementation Contract from `docs/lifecycle-artifact-contract.md` with the header, upstream refs and any new decisions. Reuse upstream scope and obligations by reference.
   - Name the approved candidate, source, files, and reason.
   - Separate the structural improvement from any requested behavior change.
   - Apply this decision tree before editing:
     - Approved candidate exists with concrete files/objective: proceed after behavior-preservation and verification contracts are defined.
     - Candidate exists but scope is ambiguous: propose the smallest safe target, including files/objective/non-goals, and stop before editing if authorization is missing.
     - No candidate exists: route to `review-code-health` or ask for the concrete objective.
     - Boundary movement is implied: route to `application-boundary-architecture` first.

2. Define the behavior-preservation contract.
   - For a structural move, compare ownership, dependencies and consumers before and after. Use existing model references where current, and bind preserved Spec items and public contracts to regression checks at the affected boundary.
   - On projects that explicitly adopt the executable-spec method, read the project profile and the relevant `spec-driven-development` writing/context references. Preserve business and compatibility items; reassess architecture constraints against current ADRs and replace implementation-specific tests only with a reason and retained behavior evidence. Do not activate a new project-wide migration.
   - Must not change public API, UI behavior, schema, snapshots, runtime behavior, errors, logs, data shape, permissions, notifications, or external I/O unless explicitly authorized.
   - Record any authorized exception before editing.
   - Treat accidental behavior changes as failures, not as acceptable cleanup.

3. Define allowed and forbidden scope.
   - Allowed scope names the exact files, modules, tests, or docs that may change.
   - Forbidden scope names adjacent cleanup, broad renames, unrelated formatting, dependency changes, migrations, generated/vendor files, and public contract changes unless authorized.
   - Keep each refactor PR focused on one structural objective.

4. Decide boundary impact.
   - Use `application-boundary-architecture` first if the change moves responsibilities across layers, changes dependency direction, introduces a new abstraction boundary, or touches public contracts.
   - Proceed only when the boundary decision is `No boundary change` or `Approved boundary movement`.

5. Define regression proof with `test-first-verification`.
   - Apply `ask.verification-proof-policy@1.0.0`: a localized, reversible, single-check refactor may use `compact_proof` only with every eligibility fact; public/cross-module changes, broad no-regression claims, multiple checks, handoff, or missing/conflicting obligations require `formal_verification_contract`.
   - Identify existing tests or checks that cover the affected behavior.
   - Add or update focused tests only when needed to prove preservation.
   - Include static checks, typecheck, build, or runtime/manual checks proportional to the refactor risk.
   - Do not claim no regression without executed evidence.

6. Implement the smallest safe refactor.
   - Compare adequate options by ongoing investigation, maintenance, verification, and operation burden before diff size; code-size reduction alone is not an improvement criterion.
   - Prefer mechanical, local, reversible steps.
   - Preserve names and public surfaces unless the approved objective is a local rename.
   - Avoid new abstractions unless they remove observed duplication, clarify ownership, or match an approved boundary decision.
   - Do not mix unrelated cleanup with the refactor.
   - Retire paths, state, and configuration made obsolete by the refactor after checking their consumers. Retention needs a current compatibility or rollout reason and retirement condition; investigate unknown usage before deletion.

7. Compare before and after.
   - For approved project history with `traceability-visualization` selected, follow its `references/work.md`. Trace former names, paths and behavior to affected guidance and checks even when `work.mjs wiki` shows no warnings. Recheck after the move. Keep unresolved differences visible and old observations intact.
   - Use the existing before/after summary to explain what structure changed, its current necessity, expected maintenance/investigation effect, and what behavior was preserved; include any retained obsolete structure and its retirement condition.
   - Inspect the final diff for hidden behavior changes, formatting churn, unrelated files, and stale comments.

8. Complete the same Implementation Contract as `controlled-implementation`.
   - Keep trace change IDs and observed upstream revisions when required by `docs/lifecycle-traceability-contract.md`. Record the actual boundary, regression evidence and any limitations.
   - Apply “Completion for implementation and refactoring” in `docs/lifecycle-artifact-contract.md`. Check the `.ask/models/profile.json` and `traceability-visualization` conditions before any graph refresh. Keep new debt local unless promotion to `improvement-ledger` is explicitly authorized and selected.

## Output

Use the shared `Execution Envelope` from `docs/execution-envelope-contract.md`. Include the following refactor details within the implementation record. Reference existing decisions instead of repeating them.

```text
Implementation Contract:
- Artifact ID:
- Artifact type: implementation
- Upstream refs: approved objective, behavior to preserve, allowed and forbidden scope
- Actual change boundary: files, components and before/after structure
- Verification attempted:
- Evidence references:
- Selected Compact Proof or Formal Verification Contract ref:
- Handoff state:

Conditional fields, omit when irrelevant:
- Trace change IDs and observed upstream revisions:
- Implementation decisions not fixed upstream: objective, preservation constraints, scope, boundary decision
- Deviations, assumptions, risks or blockers:
- Remaining limitations and authorized follow-up:
- Approved deltas:

Evidence:
- Preserved behavior, command or observation, and exact result
```

## Optional Metrics Event Candidate

Only when adoption metrics are explicitly enabled or requested, and the refactor reaches a verified durable state, include a `Metrics event candidate` following `docs/metrics-event-contract.md`.

Record refactor candidate implemented, behavior-preservation verification, validation status, related IDs, evidence references, and privacy note. Do not claim behavior preservation without executed evidence.

## Exit criteria

- A concrete approved refactor objective is named.
- Behavior-preservation contract is explicit.
- Allowed and forbidden scope are explicit.
- Boundary-impacting changes are routed to `application-boundary-architecture` before implementation.
- Regression proof is executed and recorded before claiming preservation.
- Final diff stays inside the refactor scope.
- Follow-up debt and prevention candidates remain local unless knowledge promotion is explicitly authorized.

## Failure modes

| Failure | Correction |
|---|---|
| Refactoring without an approved candidate | Route to `review-code-health` or ask for the concrete objective. |
| Stopping despite a concrete approved candidate | Proceed after behavior-preservation, scope, boundary, and selected verification proof are defined. |
| Ambiguous candidate scope | Propose the smallest safe target and stop before editing unless authorized. |
| Hiding behavior change inside cleanup | Stop and treat the behavior change as a new feature or bug fix. |
| Broad architecture rewrite | Route boundary movement to `application-boundary-architecture` and split the work. |
| Scope creep through adjacent cleanup | Keep unrelated cleanup out of the refactor PR. |
| Claiming no regression from inspection alone | Run the agreed verification or report insufficient evidence. |
