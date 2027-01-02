---
name: controlled-implementation
description: Execute a sufficient authorized change with repository conventions, current-need structural decisions, and verification checkpoints. Use after scope/spec are clear or for medium-risk code changes.
---

# Controlled Implementation

## Goal

Implement the required behavior without scope drift, speculative architecture, or unverifiable completion claims.

## Use when

- The target behavior and scope are clear enough to implement.
- A non-trivial code change is required.
- Multiple files may change but the boundary is known.
- You need a disciplined implementation loop after spec, grill, or investigation.

## Do not use when

- A business decision is open. Check `Unresolved human decisions` in the Requirement Contract and return that decision to `requirement-grill`. Hold only dependent work and continue independent authorized tasks.
- Technical choices remain open. Use `grill-design`. For settled intent that needs observable behavior or acceptance criteria, use `spec-driven-development`.
- Root cause is unknown. Use `doubt-driven-development` first.
- The operation is destructive or externally visible. Use `risk-gate` first.

## Process

For user interfaces use the active adapter's selected `ui-ux-design` decisions, `ask-ui-build` implementation checks and `ask-ui-review` rendered inspection. For reader-facing Japanese, even in localized data, read `ask-japanese-writing` when selected. Keep these supplements within the requested scope.

Check that the proposed edit is authorized for the current target. Carry the reproduction and applicable proof by reference. If a local repair changes a public promise, pause the affected edit, revisit that decision and update proof before proceeding. Preserve independent checks.

For an approved `.ask/config/project.json` with `traceability-visualization` selected, follow its `references/work.md` without a reminder. Read `work.mjs wiki` before and after a material change. Check `topic_base.active` and `resume` with the actual operation and affected paths. Check again if the change crosses another boundary. Even with no warnings, follow the changed behavior and old terms back to the affected promises, model, GitHub Issues and checks. Compare the same scope and version. Keep the Wiki and links current, surface new discrepancies and clear only those resolved at both sources. A passing test cannot settle intent.

When a change or accepted review finding leaves a consequential choice or investigation, run `work.mjs record` with the existing or new topic ID, evidence, impact and specific trigger, even when work can continue. Investigate first. Ask together only for human choices that change the current result. Record the wait before asking. Continue unaffected work. Record explicit decisions and source updates separately. Tie work and actual checks to `topic_id`, feature and model revision. Keep GitHub references in `tickets`. Compare the final diff with these records. Record roles and importance only with evidence. Never ask just to complete the record.

Before adding an unrequested mechanism, test suite or experiment, identify the outcome at risk without it. Check whether an existing path already protects that outcome. Drop speculative additions from the plan when they serve no current obligation or decision. Revisit this choice if the scope grows. Keep required checks and route an actual review request through the existing review workflow.

1. Read `docs/lifecycle-artifact-contract.md` and start the Implementation Contract before editing. When the implementation will feed a completion, merge, or release claim, use `docs/lifecycle-traceability-contract.md` to retain current upstream revisions and assign stable change refs; trivial/localized changes remain exempt.

Read `docs/ai/implementation-context.md` when it exists. Check `context_status` before using it:

- `template`: treat as missing durable context; placeholder rows and `Unknown` values are not implementation evidence.
- `initialized`: use recorded commands, implementation patterns, boundaries, generated-file policy, and stop conditions according to their evidence status.
- `stale`: refresh affected context or downgrade affected claims to `insufficient evidence` before relying on them.

Use nearby repository evidence when context is missing, a template or stale. Suggest context generation only when repeated setup has an observed cost and the selected capability would reduce it.

When the project explicitly adopts `docs/ai/executable-spec-profile.md` (or a recorded equivalent), use its current source locations and the applicable `spec-driven-development` references for context retrieval and test writing. Read the actual test bodies and applicable current ADRs; a generated index alone is not sufficient context. Carry the profile reference through the existing contract instead of creating another report. Do not impose setup or migration on projects that have not adopted the method.

If an affected constraint or consumer remains unclear and `traceability-visualization` is selected, use its optional `--context` query with operation `implementation` or `verification` on the bound path or versioned item. If the BEM term is unclear, request `view: vocabulary` with the operation and any known domain, then run the relevant entry’s `query`. Check the returned sources and outstanding constraints directly. With incomplete coverage, continue ordinary exploration and hold only decisions that need the missing evidence. Reuse current references in the contract below.

When `docs/ai/engineering-pattern-ledger.md` exists, consult it only when the task has a repeated implementation shape, project-specific pattern, or review finding that materially affects the implementation choice:

- `template`: treat as no project-specific pattern evidence.
- `active`: use matching `Verified` entries as constraints, `Supported` entries as cautions requiring current repo checks, and `Hypothesis` entries as questions only. Human authority metadata identifies who owns a statement; it does not prove implementation behavior.
- `archived`: cite for history only; do not use as current implementation guidance.

If the implementation decision depends on a prior architecture or boundary decision, consult `docs/ai/architecture-decision-memory.md` with the same evidence-status discipline and route to `application-boundary-architecture` or `adr-review` when mechanics or durable ADR action are unresolved.

At entry, fill only the header, upstream references and decisions not fixed upstream in the Output format below. Complete that record as work proceeds.

Inherit behavior, acceptance criteria, allowed/forbidden scope, proof obligations, and stop conditions from upstream refs. If any must change, record an explicit delta and obtain the decision evidence required by the owning contract.

Stop before implementation when:

- boundary mechanics are unresolved; route to `application-boundary-architecture`,
- a verification path is missing or cannot produce sufficient evidence,
- stack-specific implementation uncertainty exists and a relevant overlay is available,
- public API, schema, migration, dependency, auth, permission, billing, email, telemetry, production config, or infrastructure changes require an unresolved decision or authorization,
- generated/manual-edit boundaries are unclear,
- a human decision is required.

If the Work Package makes a later change depend on a distinguishing check, read the result for that exact promise, revision, and boundary before starting the dependent change. A counterexample reopens the responsible design; a missing result holds that task, not independently approved work. Record the affected task and next check in the existing contract rather than quietly substituting a unit test or a different population.

Do not treat passing tests as permission to expand scope beyond the contract.
Re-plan necessary work within existing authorization without asking again; an explicit forbidden boundary or unresolved upstream decision still blocks the affected work.

2. Inspect nearby patterns.

For a material change, trace the applicable specification through its owner, actual implementation and affected consumers to the checks that matter. Follow current architecture references if useful. Inspect sources directly where understanding could change the decision. Hold unsupported claims and continue independent work. A local fix needs no new diagram or report.

Before editing, inspect:

- nearest equivalent implementation,
- neighboring tests,
- error handling style,
- naming conventions,
- public interfaces,
- dependency patterns,
- stack or project overlay constraints when the contract selected an overlay.

3. Choose and implement the smallest sufficient change.

Before minimizing the diff, identify current invariants, owners, and affected providers/consumers that must be covered together. Inspect runtime or configuration connections when relevant. If observed constraints interact and plausible implementations would differ, identify the highest-impact incompatible outcome and the observable contract that rules it out. Test that distinction at the first useful boundary, before broad implementation when feasible. Do not expand scope to imagined failures or add analysis to a simple change with sufficient direct evidence. Use `scope-control` for an unclear boundary or `application-boundary-architecture` for an unresolved boundary decision; reuse decisions already made upstream.

For requests with multiple deliverables or constraints, identify each required outcome and its affected components before editing. During final diff inspection, check each outcome against the actual change and its evidence; finish authorized independent work even if another outcome is blocked. Record any unmet outcome and its specific blocker in the existing contract or envelope, without creating a separate report.

When a material structural choice exists, compare adequate options by their ongoing investigation, maintenance, verification, and operation burden before diff size. Keep meaningful responsibility distinctions. A local fix with no structural choice needs no additional alternatives or design report.

Rules:

- preserve public contracts unless explicitly changing them,
- avoid new abstractions unless justified by observed duplication or boundary pressure,
- include structural cleanup required for the authorized outcome; keep unrelated cleanup separate,
- retire paths, state, and configuration made obsolete by this change after checking their consumers; retained compatibility or rollout paths need a current reason and retirement condition,
- investigate unknown usage instead of deleting blindly or inventing a compatibility requirement,
- do not touch generated/vendor files unless required,
- prefer local reversible changes.

4. Add or update verification.

Use `test-first-verification` when behavior needs proof or a bug/regression is involved. Before implementation claims, reference the selected `compact_proof` or `formal_verification_contract` from `ask.verification-proof-policy@1.0.0`. Do not copy unchanged proof fields into the Implementation Contract. Upgrade compact to formal if a trigger emerges; never downgrade formal after failure or resume.

5. Run focused checks.

Start with the discriminating check. For a prevention change, replay the previous violation and a valid neighbor, then verify the active path before removing covered reminders. Broaden checks with risk.

6. Complete the Implementation Contract with implementation-only facts, then inspect the final diff.

Compare the resulting path with the agreed behavior and design. When meaning or ownership changes, update the affected explanation or model within authorization, otherwise propose a targeted edit. Return unresolved intent to its owner instead of editing a specification to fit the code.

For structural changes only, use the existing implementation-decision and actual-boundary fields to record a concise before/after, current structural need, and expected maintenance/investigation effect. Reference applicable upstream decisions and record obsolete structures retired or retained with their reason and retirement condition. Do not add a mandatory report, lifecycle field, or full architecture review.

Check for:

- unintended files,
- omitted required invariant, owner, or provider/consumer changes,
- obsolete paths, state, or configuration left without a current retention reason and retirement condition,
- formatting churn,
- hidden behavior changes,
- stale comments/docs,
- missing tests,
- unsupported claims.
- next action summarized in work terms such as running missing checks, preparing review, or stopping for approval.

## Completion

Apply “Completion for implementation and refactoring” in `docs/lifecycle-artifact-contract.md`. Check the `.ask/models/profile.json` and `traceability-visualization` conditions before any graph refresh. Knowledge promotion requires explicit authorization.

## Exit criteria

Implementation is complete only when:

- the Implementation Contract was created and followed or a stop condition was reported,
- the requested behavior and preserved invariants are implemented across the sufficient authorized scope,
- the diff stays inside scope,
- structural choices have current reasons and change-obsoleted structures are retired or explicitly accounted for,
- verification evidence is recorded or limitation is explicit,
- risks and assumptions are visible,
- next step is narrow.

## Output

Use the shared `Execution Envelope` from `docs/execution-envelope-contract.md` for route, evidence, stop reason, and next action. This skill emits the Implementation Contract and implementation summary below; it does not repeat the envelope fields.

```text
Implementation Contract:
- Artifact ID:
- Artifact type: implementation
- Upstream refs:
- Actual change boundary: files and components changed
- Verification attempted:
- Evidence references:
- Selected Compact Proof or Formal Verification Contract ref:
- Handoff state:

Conditional fields, omit when irrelevant:
- Trace change IDs and observed upstream revisions:
- Change class: feature | bug fix | refactor | cleanup | test | docs
- Implementation decisions not fixed upstream:
- Implementation context / engineering pattern / architecture memory / stack overlay refs:
- Deviations from upstream contracts:
- Newly discovered assumptions, risks, or blockers:
- Remaining limitations:
- Approved deltas:

Evidence:
- Claim, command or observation, and exact result
```

## Optional Metrics Event Candidate

Only when adoption metrics are explicitly enabled or requested, and the implementation reaches a meaningful durable state, include a `Metrics event candidate` following `docs/metrics-event-contract.md`.

Use counts, related IDs, verification references, and a privacy note. Do not store raw prompts, secrets, customer data, or detailed improvement-ledger findings.

## Failure modes

| Failure | Correction |
|---|---|
| Implements an unresolved business choice | Return it to `requirement-grill` before editing the affected behavior. |
| Refactors while implementing | Split cleanup unless required for the change. |
| Copies patterns without checking tests | Inspect tests and contracts near the pattern. |
| Claims complete from diff alone | Record verification evidence or downgrade claim. |
| Replays Requirement, Spec, scope, or proof prose | Replace unchanged content with upstream refs. |
