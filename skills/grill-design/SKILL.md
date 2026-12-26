---
name: grill-design
description: Stress-test a plan or design before implementation. Use when the user says "grill me", asks for design critique, or proposes a plan with unresolved decisions.
---

# Grill Design

## Goal

Resolve material design choices before implementation.

## Use when

- The user asks to be grilled.
- Requirements are ambiguous.
- A design decision will shape APIs, data, state, workflows, or tests.
- The failure modes are not yet explicit.
- A tradeoff needs a prototype, comparison or synthesis.

## Do not use when

- The task is a trivial edit.
- The plan, acceptance criteria and verification are settled and no comparison is requested.

## Process

Reuse the semantic IDs of the affected promises. Give distinct design alternatives meaningful qualifiers. Keep approval and replacement in explicit records, independent of naming.

Compare alternatives against the same retained outcomes, contracts and counterexamples. Identify which adopted decisions each option would reopen. Use `traceability-visualization` only if selected and useful. Otherwise inspect the relevant sources directly.

1. Convert intent into a falsifiable outcome.

```text
Outcome:
Must remain true:
Failure condition:
```

2. Follow only branches that could change the decision, including user behavior, state ownership, data protection, interface compatibility, failure handling and rollout.

3. Before asking, check the sources. For a consequential boundary decision, compare the current design (if any), the smallest adequate change and any material alternative under the same input and constraints. Show who owns state, what happens in order, the result and side effects, the quality requirement at stake, operating costs and uncertainty.

Use only selected capabilities for comparisons that help the decision. Choose `architecture-modeling` for current and proposed responsibilities, `spec-driven-development` for candidate promises, `code-visualization` for a source-backed path or a separate `design-preview` of unbuilt options, or `engineering-documentation-generation`’s `references/diagram-selection.md` for contracts and state. Without an optional capability, use ordinary prose or a small table. Keep unapproved proposals and observed trial results distinct. Do not require HTML or a saved diagram.

When an observable difference could change the choice, [try independent alternatives](references/prototype.md) at the smallest useful scale. Run feasible comparisons, recheck any synthesis and mark missing evidence. A prototype grants no implementation approval. Explain the recommendation and tradeoff, then ask one question only if the answer changes the plan.

When an adopted project has competing state owners, compatibility contracts or deployable slices that users can distinguish, or the user explicitly requests this strategy, compare the proposed owners and their consumers at the same distinguishing scenario. Pick the least costly adequate mechanism, including keeping the current structure; a mock-friendly class or a new service alone is not a reason to split. State which observation would rule out the chosen design and which work should wait for it. Before choosing the boundary, consult `spec-driven-development`’s `references/decision-led-test-strategy.md` if selected, even when the user did not name the method. Report a missing capability if that strategy is required.

4. After a correction, revisit only the affected differences. Refer the decision to its existing design record, Requirement, Spec or ADR owner, then connect authorized guide changes, implementation and checks to that decision. A preview is never a decision record.

5. Stop when the implementation boundary and acceptance criteria are clear.

## Output

```text
Design decision summary:
- Goal:
- Non-goals:
- Decisions:
- Recommended unresolved decisions:
- Constraints:
- Open questions:
- Acceptance criteria:
- Implementation boundary:
- Verification plan:
```

## Exit criteria

- Key design branches have been considered.
- User decisions are separated from repository facts.
- Open questions are explicit and minimal.
- Implementation can start without encoding hidden assumptions.

## Failure modes

| Failure | Correction |
|---|---|
| Asking all questions at once | Ask the next material question only. |
| Treating “reasonable” as sufficient | Name failure modes and acceptance criteria. |
| Asking the user what the repo can answer | Inspect the repo. |
| Designing past the need | Stop at the smallest implementation boundary. |
