---
name: work-package-compiler
description: Convert confirmed Requirement, Spec, or design artifacts into an agent-ready Work Package with executable scope, dependencies, stop conditions, and evidence expectations.
---

# Work Package Compiler

## Goal

Convert confirmed upstream contracts into an agent-ready Work Package without replaying their rationale or behavior prose.

This is a transformation skill. It does not make business decisions and must route back to `requirement-grill` when required decisions are unresolved.

## Use when

- A Requirement Contract is available and business decisions are sufficiently resolved.
- A human wants an executable task for another agent or future session.
- Scope, non-goals, verification, risk gates, and review gates need to be packaged together.
- Domain rules from `docs/ai/domain-rule-ledger.md` should be applied as constraints.

## Do not use when

- User intent, desired outcome, or business decision boundary is still unclear.
- The task needs technical design stress testing before it can be safely implemented.
- The user asked for implementation now and no packaging handoff is needed.
- The package would hide risk gates or unresolved decisions inside a prompt.

## Process

Package confirmed work for execution, even if the recipient is another agent. Reuse settled acceptance decisions. Send an unresolved business choice to `requirement-grill` and keep its dependent step out of executable scope. Use `handoff-generation` for resuming work already in progress.

Carry material change paths into the existing scope, upstream refs, rechecks and pending decisions. Keep unrelated work independent. Use `traceability-visualization` only if selected and useful. Otherwise inspect the relevant sources directly.

For each affected topic, carry its ID, adopted revision, decision evidence, scope and exact Requirement, Spec or ADR change by reference. Distinguish selection, reflection in the source, implementation and executed verification. When reflection is pending, identify the target without asking the same question again. Preserve open branches and reasons for withdrawals. Keep the complete unresolved inventory and resume stops on the affected plan. Validate independent work in a separate plan against current inputs.

1. Read `docs/lifecycle-artifact-contract.md` and verify inputs. When task-level traceability is required for the current claim, use `docs/lifecycle-traceability-contract.md` and assign stable task IDs; do not require them for trivial or unrelated claims.
   - Requirement Contract from `requirement-grill` or equivalent approved spec.
   - Relevant repo facts and project overlay.
   - Domain rules from `docs/ai/domain-rule-ledger.md` when present.
   - Review/implementation context when present.
   - Engineering pattern, verification pattern, and architecture decision memory ledgers when present and relevant.
   - Verification policy and commands when available.

2. Check blockers before compiling.
   - Check the Requirement Contract’s `Unresolved human decisions`. Route open business choices to `requirement-grill`. Omission downstream is not approval.
   - Route unresolved technical choices to `grill-design`. Use `spec-driven-development` when a settled requirement needs observable behavior or acceptance criteria.
   - If risk gates require approval, expose them; do not bury them in the agent prompt.
   - When current `ask_epic_admission` policy returns `work_package_plan_required`, do not begin repository mutation from a single unvalidated package. Compile the bounded packages, then validate their current DAG, scope, acceptance ownership, stack, publication, review, and verification topology under the repository's current Epic Admission and Work Package Plan contract.
   - Preserve lifecycle `Dependencies` as external or free-form prerequisites. Record plan-local ordering only in `depends_on_package_ids`, and keep the deterministic lifecycle Work Package projection valid.
   - A plan may only mirror human-approval status and immutable evidence from the trusted current context; never infer or self-assert approval from a recognizable authority identity.

For a decision-led test strategy, carry the approved promise and chosen design by reference. Order the distinguishing check before costly dependent work. Name what proceeds on success, what must change on failure, and which portion remains blocked if evidence or authorization is unavailable; do not release, silently narrow a promise, or stop unrelated approved work. Reuse existing task/dependency and stop-condition fields.

3. Keep evidence status visible.
   - Mark target files/modules as `Verified`, `Supported`, `Hypothesis`, or `Unknown`.
   - Do not invent target files when repo evidence is missing.
   - Use scoped `Verified` domain rules as constraints; keep human authority metadata separate from truth strength.
   - Use `Supported` domain rules as cautions.
   - Use `Hypothesis` domain rules only as questions or warnings.
   - Use `Verified` engineering, verification, and architecture memory entries only when their scope matches the Work Package; human authority metadata alone is not implementation proof.
   - Treat `template`, stale, archived, missing, or hypothesis ledger entries as insufficient evidence for constraints.

4. Produce a Work Package that owns only the executable change boundary.

When a boundary affects ordering or verification, use the existing scope, dependency, upstream reference and stop fields to identify the affected contract, Spec and relevant model elements at their checked revision. Omit uncertain mappings and inspect the sources directly. No separate model deliverable is required.

Use the Output format below. Reference the invariants to preserve and the checks that could expose a change. Record anticipated gates with their conditions. Reassess them against the actual change at review.

5. Confirm execution readiness.
   - Package independent settled tasks. Hold only work that depends on unresolved decisions and record its prerequisites.
   - At review, `review-router` runs the `review-ai-quality` baseline first. Require `review-domain-impact` for observed mapped signals such as `business_rule_change`. Verified preservation alone triggers no domain gate. Missing proof of preservation leaves the relevant judgment `insufficient_evidence`.
   - The user-facing next action must be a work action, not only the name of the next skill.
   - `ordinary_execution_allowed` means only that an epic plan is not mandatory; it never waives verification, review, risk, or approval gates.
   - A valid Work Package Plan is packaging evidence, not implementation approval or merge readiness.

## Output

Use the shared `Execution Envelope` from `docs/execution-envelope-contract.md` for route, evidence, stop reason, and next action. This skill emits the Work Package below; it does not repeat the envelope fields.

```text
Work Package:
- Artifact ID:
- Artifact type: work_package
- Upstream refs:
- Allowed scope:
- Forbidden scope:
- Ordered implementation tasks:
- Dependencies:
- Stop conditions:
- Expected implementation and verification evidence:

Conditional fields, omit when irrelevant:
- Trace task IDs:
- Likely files/modules with evidence status:
- Required review or risk gates:
- Applicable memory or rule IDs:
- Deltas: target ref / field / previous / new / reason / decision evidence:

Route:
- executable | requirement-grill | grill-design | spec-driven-development | needs human decision
```

## Exit criteria

- The Work Package is independently executable or explicitly blocked.
- Business assumptions are not converted into implementation scope.
- Verification and review gates are named.
- Domain rules are applied according to evidence status.
- The reviewer can tell what must not be touched.
- Requirement and Spec content is inherited by reference instead of copied.

## Failure modes

| Failure | Correction |
|---|---|
| Making the business decision during packaging | Route back to `requirement-grill`. |
| Hiding risk gates in the prompt | List them in `Required review or risk gates`. |
| Inventing target files | Mark scope as `Hypothesis` or `Unknown`. |
| Assuming a business rule is unchanged | Require evidence for preservation. Revisit the gate conditions if the observed behavior differs. |
