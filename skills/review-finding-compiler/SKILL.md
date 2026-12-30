---
name: review-finding-compiler
description: Convert repeated or high-impact review findings into reusable review judgment, prevention rules, or follow-up targets without hiding current blockers.
---

# Review Finding Compiler

## Goal

Turn review findings into durable prevention knowledge when evidence supports reuse, while keeping current PR blockers in the current review output.

This skill sits after review gates. It does not replace `review-router`, `review-code-health`, `review-to-rule-compiler`, or `improvement-ledger`.

## Use when

- A resolved or separately tracked finding is explicitly selected for reuse because it recurs, has high impact or is mechanically detectable.
- A finding should become a future checklist item, validation check, lint/test/check, implementation pattern, verification pattern, review context, or improvement-ledger entry.
- Review noise, false positives, and suppression rules need to be captured.
- `docs/ai/review-rule-ledger.md` needs an entry added, refreshed, deprecated, or contradicted.

## Do not use when

- The selected finding is unresolved and has no separate tracking, or promotion would hide or downgrade a current blocker.
- The finding is a domain or business rule candidate; use `review-to-rule-compiler`.
- The finding is only a one-off cleanup with no reusable lesson; use the current review or `improvement-ledger`.
- The evidence is a generic best practice with no repository signal.

## Process

1. Check each finding ID independently before promotion.
   - Keep every current blocker in the PR review. Other blockers do not disqualify an eligible finding.
   - For each finding explicitly selected for reuse, check its evidence, resolution or separate tracking reference, and reason for reuse. Hold that finding if any of these is missing.
   - Only non-blocking follow-up can become `improvement-ledger` work.

2. Classify the finding.
   - Review layer: domain, architecture, design, logic, output quality, verification, maintainability, mechanical, adversarial risk, evidence.
   - Group independent incidents, corrections and findings by the broken promise and admitting boundary. Keep the trigger, valid exception and repeat pattern.
   - False-positive risk and suppression condition.

3. Route by prevention target.
   - Domain/business rules -> `review-to-rule-compiler`.
   - Implementation shape -> `engineering-pattern-ledger`.
   - Evidence expectation -> `verification-pattern-ledger`.
   - For technical prevention, weigh a single owner/data shape, a narrower type or API, a static check, then a behavioral test against change and maintenance cost. Give the selected owner an action, historical failure and valid control. Use guidance for residual judgment.
   - Non-blocking work -> `improvement-ledger`.
   - Review guidance -> `review-rule-ledger` or `review-context-generation`.

4. Classify evidence status.
   - Use `ask.claim-evidence-status@1.0.0`: `Verified`, `Supported`, `Hypothesis`, `Unknown`, or `Falsified`.
   - Record human authority and rule lifecycle/conflict in separate fields. Use `not_asserted` unless human confirmation is documented. Proposed rules for `ask rules prepare` always start with `not_asserted`.
   - Do not promote `Hypothesis` to a rule or check.

5. Propose only the selected follow-up. Write a review rule only when authorized and still needed. Retire duplicate guidance only after the active check rejects the old failure and accepts the valid control.

## Output

Summarize the decision and current PR handling by source finding ID. Include review rule fields only for a review rule. A stored rule requires all fields from Review rule ID through Owner. Keep the routing decision and PR summary outside the entry.

Validate JSON entries against `schemas/review-rule-ledger-entry.schema.json` with the rule ID in `id`. If the schema is missing locally, check the same version of the ASK runtime. If unavailable there too, report validation as unverified and keep the proposal separate.

```text
Review finding compilation:
- Source finding ID and resolution or tracking reference:
- Decision: add review rule | route domain rule | route engineering pattern | route verification pattern | route improvement | propose check | insufficient evidence
- Review rule ID:
- Finding pattern:
- Review layer:
- Trigger signal:
- Why it matters:
- Current PR blocker policy:
- Suggested prevention target:
- Evidence source:
- Evidence status:
- Authority status: not_asserted | human_confirmed
- Record state: active | deprecated | contradicted
- Repeat pattern:
- False-positive risk:
- Suppression rule:
- Staleness trigger:
- Owner:

Current PR handling:
- Blockers retained in current review:
- Non-blocking follow-up:
- Durable candidates:
```

## Exit criteria

- Current PR blockers are not hidden in a ledger.
- Domain rule candidates are routed to `review-to-rule-compiler`.
- The prevention target matches the finding and evidence strength.
- False-positive and suppression handling is explicit.
- Mechanically detectable findings include a concrete check proposal or are left as review guidance.

## Failure modes

| Failure | Correction |
|---|---|
| Moving blockers out of the PR review | Keep blockers in the review decision. Check eligibility for reuse separately by finding ID. |
| Duplicating domain-rule extraction | Route domain/business findings to `review-to-rule-compiler`. |
| Turning every comment into a rule | Require repeat pattern, high impact, or human confirmation. |
| Creating noisy checks | Record false-positive risk and suppression rules. |
