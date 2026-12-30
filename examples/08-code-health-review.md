# Example: Code health review

## Request

```text
Review this diff for code-health risk. Separate current PR blockers from debt that should become a separate PR or improvement-ledger candidate.
```

## Workflow

Use:

```text
review-router -> review-ai-quality baseline -> review-code-health for the explicit audit and observed risks -> improvement-ledger only for separately accepted follow-up
```

## Expected output

```text
Baseline review:
- Gate: review-ai-quality
- Status: fail
- Evidence: changed validation helper, nearby tests, and manifest/report generation were inspected.

Additional required gates:
- review-code-health: status=fail; evidence=checked the validation helper and reproduced the missed count drift in the report; signals=code_health_review_requested,maintainability_risk,testability_risk

Missing evidence:
- none

Findings:
- Finding ID: F-VALIDATION-001
  Severity: major
  Merge blocker: true
  Practical impact: quality docs can drift while validation reports no stale count.
  Trigger or failure trace: maintainability_risk → review-code-health → the detector misses `current N-skill system`.
  Evidence location: scripts/validate-repo.mjs:120 and its nearby tests.
  Required post-fix condition: recognize the hyphenated form and add a passing regression fixture.
  Category: rule_gap
- Finding ID: F-DOCS-001
  Severity: minor
  Merge blocker: false
  Practical impact: adoption examples remain harder to understand.
  Trigger or failure trace: maintainability_risk → review-code-health → adjacent documentation observation.
  Evidence location: docs/usage-ja.md.
  Required post-fix condition: track separately only if an owner accepts the improvement.
  Category: documentation_debt
```

If the requested audit finds no problems, keep `code_health_review_requested`, cite the checked scope and report `- none` under Findings. Omit this gate in ordinary reviews with no mapped signal.
