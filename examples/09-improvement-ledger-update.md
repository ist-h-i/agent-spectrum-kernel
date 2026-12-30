# Example: Improvement ledger update

## Request

```text
Draft an improvement-ledger entry for reusable finding F-42. Leave the ledger and checks unchanged.
```

## Workflow

Use:

```text
review-finding-compiler checks eligibility by finding ID -> improvement-ledger draft -> ask.claim-evidence-status@1.0.0 inline
formal evidence-ledger only when a closed audit trigger applies
review-code-health only if findings still need detection
```

## Input findings

```text
1. PR #42 corrected repeated stale count strings in adoption docs (F-42). The reviewer requested a separate prevention proposal. Evidence: review comment links docs/quality-rubric.md and docs/validation-report.md.
2. "The code feels messy." No file, line, impact, or source evidence.
3. PR #42 suggested turning the repeated stale count issue into a validation fixture.
```

## Expected output

```text
Improvement ledger update:
- Ledger target: docs/ai/improvement-ledger.md
- Ledger status: active project ledger
- Source reviewed: PR #42 review findings
- Entries added: none
- Draft only: IMP-0001, subject to an ID check at write time
- Entries updated: none
- Entries moved: none
- Current PR blockers kept out of ledger:
  - none for F-42. The original corrections are in PR #42.
- Follow-up routes:
  - validation script fixture for mechanically detectable stale count strings

Finding ID:
- IMP-0001

Source:
- PR #42 review comment F-42

Finding:
- Stale skill-count references recurred across adoption and validation docs.

Category:
- repeated_finding

Evidence:
- Verified: PR #42 review links `docs/quality-rubric.md` and `docs/validation-report.md`.

Impact:
- Validation can appear trustworthy while adoption docs still describe an old skill baseline.

Severity:
- medium

Urgency:
- soon

Decision:
- backlog

Recommended action:
- Propose a validation fixture for stale count phrases. Record conversion only after the check exists and has been exercised.

Prevention target:
- validation script

Owner / status:
- unassigned
- triaged (proposed)

Refresh rule:
- Review by the next manifest skill-count change or before the next release.

Close condition:
- Validation fixture fails for stale count phrases and passes for the current manifest count.

Not recorded:
- "The code feels messy" was rejected because it has no source, evidence, impact, decision, or close condition.
```

Ledger work starts from existing findings. Detection belongs to `review-code-health`; implementation belongs to the selected implementation or refactor workflow.
