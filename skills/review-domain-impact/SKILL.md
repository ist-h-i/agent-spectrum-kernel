---
name: review-domain-impact
description: Review whether a code change introduces, modifies, or removes business behavior, domain rules, workflow responsibility, state semantics, operational meaning, reporting meaning, notification timing, permissions, approval/completion criteria, or generated text used for business judgment. Use after the review-ai-quality baseline when review-router identifies a mapped domain signal.
---

# Domain Impact Review

## Goal

Determine what business reality the change modifies and whether that domain change is explicit, authorized, and correctly represented.

## Use when

After the baseline, use this gate for exact signals mapped by `schemas/review-signal-gate-map.json`. Inspect the affected business meaning, for example:
- business workflow,
- business rules,
- permissions or responsibility,
- status/state semantics,
- approval, rejection, completion, or escalation criteria,
- reporting, metrics, evaluation, or billing meaning,
- notifications with operational meaning,
- user-visible behavior that changes work decisions,
- data meaning, not only data shape,
- generated text used for business judgment,
- automation that replaces or changes a human step.

## Do not use when

- No mapped domain signal is present, including a mechanical edit or internal refactor with verified unchanged meaning. A preservation goal alone proves nothing. If evidence is missing, report the affected judgment as `insufficient_evidence` through `review-router`.
- The task is to create or modify domain rules. Use `domain-rule-ledger` or `review-to-rule-compiler`.

## Process

1. Gather domain input sources when available.

```text
Domain input sources:
- Requirement Contract:
- Work Package:
- Domain Rule Ledger:
- Review context:
- Repository orientation / initial analysis:
```

Treat missing, template, stale, or contradicted inputs as evidence limitations. Do not infer confirmed business truth from placeholders.

Compare the same input before and after the change independently of its declared category. Follow consumers through defaults, zero and empty values, exceptions, data loss and authorization. Check observed outcomes against the current acceptance example.

For a calculation, compare results across versions and reconcile what the user sees with the authoritative result for the same transaction within each version. A discrepancy can persist across versions, and two matching values can change together. If observations are missing, specify both comparisons in the investigation and identify who can run them. Leave the affected judgment unverified.

A demonstrated violation stops the affected change for repair even if tests pass or a rule change is pending. Keep the counterexample in this review. Separately, cite the request or changed premise and refer that decision to its authorized owner. For a new scope, confirm the applicable rule and who can decide it before treating a difference as a violation. Record an unregistered decision as a candidate.

With `traceability-visualization` selected, its `decision-impact.mjs --observations` input in `decision-guide.md` accepts these comparisons. Otherwise record the same evidence directly. Preserve topic ID, revision, evidence references, checked consumers including unchanged cases, and missing or stale observations. Limit conclusions to inspected cases.

Where an architecture view identifies affected actors or owners, follow its references to the current Spec and applicable domain rules. Check the behavior in the diff and its consumers. Structural ownership alone cannot decide a business promise or waive a risk gate.

When a scenario animation is supplied or requested, compare its source acceptance revision, test expectations and observed execution, using `spec-driven-development/references/scenario-visual-review.md` only when that optional capability is selected. Read the underlying tests and mock boundaries. Keep unasserted values, changed inputs and unobserved behavior visible; replay success is not human approval or proof of application-wide behavior. The visual aid does not add or waive review gates.

For a decision-led strategy, follow the agreed Requirement decision to the exact Spec item, chosen owner, Work Package/Verification obligation and executed Evidence used by this change. Compare supported and excluded populations. Green evidence for a draft, a different record, a mock or a previous revision cannot authorize confirmed output for the affected record. If the evidence contradicts the chosen boundary, identify the design or task that must be reopened; if the business promise changed, return that specific decision to its owner. Do not grant release approval here.

2. Apply evidence priority.

```text
1. Current explicit user requirement / issue / approved spec
2. Verified domain rule with explicit source/authority metadata
3. Verified production/repo behavior
4. Supported domain rule
5. Hypothesis domain rule
```

Rules:
- `Verified` domain rules may be used as review constraints when scope matches; human authority metadata identifies ownership but does not promote evidence.
- `Supported` rules may support caution or insufficient-evidence findings.
- `Hypothesis` rules may generate questions or warnings, but cannot be the sole basis for fail or block.
- Rules with `Record state=contradicted` must be reported as conflicts requiring human/domain-owner decision.
- Stale rules require explicit review before use as constraints.

3. Identify the domain object.

```text
Business object:
Business action:
Business state:
Business actor:
Business rule:
Business outcome:
```

4. Compare before and after business behavior.

```text
Before:
After:
Changed business meaning:
```

5. Classify the change.
   - no domain impact,
   - domain-preserving implementation change,
   - explicit domain change,
   - implicit domain change,
   - unauthorized domain change,
   - insufficient domain evidence.

6. Check evidence.
   - issue or requirement,
   - spec or docs,
   - user request,
   - ADR or decision record,
   - tests,
   - production behavior.
   - Requirement Contract,
   - Work Package,
   - `docs/ai/domain-rule-ledger.md`,
   - `docs/ai/review-context.md`,
   - repository orientation or initial analysis.

7. Check domain rules.

```text
Domain rule checks:
- Applied confirmed/verified rules:
- Supported rules considered:
- Hypothesis rules used only for questions:
- Contradicted record states / stale rules:
```

8. Identify responsibility shift.
   - who gains responsibility,
   - who loses responsibility,
   - who gets new information,
   - who may make a different decision because of the change.

9. Separate AI-verifiable checks from human decisions.
   - AI-verifiable: explicit requirement, repo behavior, tests/docs alignment, confirmed/verified rule consistency.
   - Human decision required: new business rule, value tradeoff, owner approval, contradiction resolution, stale rule confirmation.

10. Decide required action.
   - pass,
   - pass_with_comments for a non-blocking domain note,
   - request domain clarification,
   - require product/domain owner approval,
   - require ADR/domain decision record,
   - block.
   - State the next action in work terms, not only as another skill name.

## Finding contract

Any actionable domain finding follows `ask.review-finding@1.0.0` in `docs/review-finding-contract.md`. Use one impact-ordered inventory; category may be `domain` metadata. Do not emit an empty domain category section.

## Output

Use the `review-router` report format. Summarize these working notes in one Additional required gates entry with the exact signal IDs. Report missing inputs under Missing evidence.

Use the shared `Execution Envelope` from `docs/execution-envelope-contract.md` for route, evidence, stop reason, and next action. This skill emits a gate result, not final merge approval.

```text
Domain impact gate:
- Gate status: pass | pass_with_comments | fail | insufficient_evidence
- Evidence: checked target, supporting facts and any residual risk
- Actionable findings: shared fields, optional category `domain`
- Classification and business before/after:
- Domain sources and rule checks:
- Decision / responsibility boundary:
- Missing evidence or required approval:
```

## Exit criteria

- Domain impact classification is explicit.
- Business before/after is documented when impact exists.
- Missing owner approval or domain evidence is visible.
- Every actionable finding uses the closed common finding fields and impact order.
- A PR with possible domain impact is not approved by logic/design review alone.

## Failure modes

| Failure | Correction |
|---|---|
| Treating validation changes as logic only | Check whether acceptance criteria changed. |
| Treating enum/status changes as type-only | Check state semantics and operational meaning. |
| Treating notification changes as UX-only | Check responsibility and intervention timing. |
| Mixing domain with architecture | Decide what business truth changes before deciding system boundaries. |
