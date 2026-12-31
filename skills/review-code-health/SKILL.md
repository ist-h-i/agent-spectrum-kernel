---
name: review-code-health
description: Inspect code for technical debt, vulnerabilities, refactor candidates, coding smells, maintainability risks, and improvement backlog candidates.
---

# Code Health Review

## Goal

Find evidence-backed code-health issues and classify them into actionable current-PR fixes, separate refactor work, improvement backlog items, or AI rule/check feedback without silently expanding the current review scope.

This skill focuses on debt discovery and classification. It does not replace ordinary correctness review, architecture review, adversarial review, or refactor implementation.

Security boundary: this skill can identify evidence-backed vulnerability and security-weakness signals during code review, but it is not a full security audit, SAST replacement, dependency vulnerability scan, threat modeling process, penetration test, or compliance review.

## Use when

- A recurring correction needs a cause and a prevention recommendation, even outside a review.
- The user asks for technical debt review, code smell inspection, vulnerability-oriented code review, maintainability audit, or refactor candidate discovery.
- A PR, diff, commit, patch, or repository area may introduce or expose non-blocking code-health risk.
- Repeated review findings should be categorized as improvement candidates instead of being lost as one-off comments.
- The review question includes whether a finding should become an AI implementation rule, review checklist item, validation check, lint/test/check, or project overlay update.

## Do not use when

- The only question is whether the PR is correct. Use `review-ai-quality` after `review-router`.
- The primary issue is a hard-to-reverse dependency, public API, persistence, or ownership boundary. Use `review-architecture-impact` or `application-boundary-architecture`.
- The primary issue is misuse, blast radius, security/privacy abuse path, or prompt/generated-output adversarial risk. Use `review-adversarial-risk`.
- The task is to implement an approved refactor. Use `refactor-implementation`.
- The task is to store, prioritize, or update improvement items after findings already exist. Use `improvement-ledger`.
- If the target is missing, report `insufficient_evidence` through `review-router`. Do not infer a clean result.

## Process

1. Define review target and scope.
   - Identify the diff, files, directory, PR, issue, review comments, or CI output under review.
   - Separate current-PR blockers from observations that belong in a separate PR, project-level improvement, or no-action bucket.
   - Read nearby implementation, tests, public contracts, docs, and existing review context when needed.

2. Decide applicability before findings.
   - For an explicit code-health audit, `review-router` uses `code_health_review_requested` after one scoped baseline. Inspect the requested surface even if no defect is apparent. A clean result needs checked evidence and no invented finding.
   - In other reviews, use this gate only for an observed signal mapped to it. The urgency of a finding does not determine applicability.

3. Inspect required categories.
   - vulnerability / security weakness signals within the reviewed code
   - technical debt
   - refactor candidate
   - coding smell
   - maintainability risk
   - testability risk
   - performance risk
   - dependency / tooling risk
   - dead code / obsolete pattern
   - duplicated logic
   - abstraction boundary problem
   - repeated review finding

4. Build findings only from evidence.
   - Use file paths, line numbers, snippets, repeated patterns, review comments, CI output, or repository conventions as evidence.
   - Do not report vague concerns without an observed pattern and impact.
   - Do not treat every small style preference as debt.
   - Before proposing retirement of code, scripts or workflows, trace actual entry points, indirect users and any rollout or recovery obligation. Show the upkeep or failure they cause and how the retained path meets the obligation. Unchecked use remains unknown.
   - For suspected duplicate tests, compare the fault, boundary and assertion. Two checks of the same helper may miss a broken caller. Keep a consumer check that detects a distinct failure, even with identical inputs. If a test rejects an equally valid implementation, identify the promised outcome to protect instead. Check the cost of losing coverage as well as the cost of maintenance.

5. Classify action and scope.
   - Use the shared review severity vocabulary: `blocker`, `major`, `minor`, or `nit`.
   - Use urgency to describe timing: `now`, `soon`, `backlog`, or `observe`.
   - Use recommended action to separate fixing, backlog creation, rule/check feedback, later refactor, or acceptance.
   - Use scope guidance to keep current-PR blockers separate from separate-PR or project-level improvements.
   - Use `docs/debt-lifecycle-contract.md` vocabulary when handing off non-blocking debt: detected, recorded, planned, in_progress, resolved, converted_to_rule, converted_to_check, accepted, wont_fix, or stale.

6. Route specialized signals.
   - Security weakness with abuse path or privacy risk may require `review-adversarial-risk`.
   - Boundary or dependency direction issues may require `review-architecture-impact`.
   - Unsupported safety, readiness, performance, or reliability claims are downgraded inline. Select `evidence-ledger` only when the shared contract activates a formal audit.
   - Risky external action requires `risk-gate`.

7. For recurring corrections, costly failures or an explicit audit of agent instructions and workflow steps, use [prevention and simplification](references/prevention.md). Prefer removing the cause at its owner. Preserve human decisions and required checks. A small local repair needs no extra workflow.

## Output

For a standalone recurring-correction investigation, report the cause, reproducer, valid neighboring case, prevention recommendation, evidence and gaps. Use the investigation output when required. Do not require a review route or invent an audit signal. The gate instructions below apply only to evaluative reviews.

In a review, use the `review-router` report format. Summarize these working notes in one Additional required gates entry with the exact signal IDs. Report missing inputs under Missing evidence.

Actionable code-health findings follow `ask.review-finding@1.0.0` in `docs/review-finding-contract.md` and join the one impact-ordered review inventory. Urgency, durable handoff, or rule/check promotion stays outside the finding item and references its Finding ID.

```text
Code health review:
- Gate status: pass | pass_with_comments | fail | insufficient_evidence
- Evidence: checked target, supporting facts and any residual risk
- Actionable findings: shared fields, optional category `code-health`
- Scope reviewed:

Code-health follow-up:
- Finding ID: urgency, current/separate scope, durable handoff or rule/check candidate

Specialized signals routed:
- Architecture:
- Adversarial/security:
- Evidence:
- Risk:

Evidence reviewed:
- ...

Residual risk:
- ...
```

## Optional Metrics Event Candidate

Only when adoption metrics are explicitly enabled or requested, and code-health review produces a durable result, include a `Metrics event candidate` following `docs/metrics-event-contract.md`.

Use counts for debt detected, ledger candidates, converted rules/checks, and refactor candidates. Keep detailed findings in the review output or improvement ledger, not duplicated in the metrics event.

## Exit criteria

- Each actionable finding uses the closed common fields and impact order.
- Urgency, scope guidance, and AI-rule feedback reference the Finding ID outside the finding item.
- Current-PR blockers are separated from separate-PR or backlog candidates.
- Refactor implementation is not performed during the review.
- Existing review gates keep their responsibilities.
- Route non-blocking findings to `improvement-ledger` only when durable tracking is authorized and the skill is selected.

## Failure modes

| Failure | Correction |
|---|---|
| Turning every review into a debt audit | Run this gate only when the review question or observed risk makes code health applicable. |
| Replacing correctness review | Route ordinary design, logic, test, and scope findings through `review-ai-quality`. |
| Reporting vague smells | Require code evidence, impact, and scope guidance. |
| Expanding the current PR | Mark non-blocking debt as separate PR or project-level improvement. |
| Implementing refactors while reviewing | Stop at findings and hand off to an implementation workflow. |
