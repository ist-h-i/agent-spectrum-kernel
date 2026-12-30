---
name: review-final-merge-gate
description: Make the only final merge decision when explicitly requested, after the mandatory baseline semantic review and every exact-signal additional gate.
---

# Final Merge Gate

## Goal

Produce the final merge decision from current baseline, specialized-gate, finding, and evidence results without replaying debug diagnostics or hiding missing checks.

## Use when

- The user or adapter explicitly requests a final merge decision.
- review-router has established the mandatory baseline and any additional required gates.

## Do not use when

- No final decision was requested.
- The baseline route has not been established.
- A risky action is about to execute and risk-gate has not cleared it.

## Process

1. Confirm authority and order.
   - schemas/review-signal-gate-map.json names this as the requested-only final gate.
   - It runs last.
   - The router and baseline never approve.

2. Collect the current route.
   - exactly one review-ai-quality baseline result;
   - every exact-signal additional gate result;
   - applicable automated evidence;
   - missing target/diff/changed-file/contract/test/output/context/CI evidence;
   - one ask.review-finding@1.0.0 inventory;
   - formal evidence-ledger and lifecycle trace refs when their independent triggers apply.

3. Fail closed on missing required evidence.
   - Missing baseline result is under-processing.
   - Missing baseline capability is capability_missing.
   - A required gate without current evidence remains insufficient evidence.
   - Missing applicable input remains insufficient evidence, never skipped or pass.
   - Check the managed or inline Execution Envelope. The review remains incomplete if `evidence_status.checked` has no nonblank entry, `evidence_status.missing` is nonempty, or `stop_reason.status` is neither `none` nor `completed`.
   - A lower-level pass cannot override domain, architecture, output, adversarial, risk, approval, or evidence failure.

4. Validate the finding inventory.
   - Preserve every current Finding ID and required field.
   - Order merge blockers first, then severity, then Finding ID.
   - Do not hide a blocker in suggestions or a durable follow-up.
   - Accepted risk remains explicit and separately authorized; absence of objection is not acceptance.

5. Decide.

Apply one closed decision matrix with this precedence:

`block > insufficient evidence > request changes > approve with comments > approve`

| Decision | Use when |
|---|---|
| approve | Baseline and every required additional gate are `pass`, Findings and Missing evidence are empty, and no higher-precedence condition exists. |
| approve with comments | Every gate is `pass` or `pass_with_comments`, at least one gate is `pass_with_comments` or one complete non-blocking `Minor`/`Nit` Finding exists, Findings contain no `Blocker`/`Major` or merge blocker, Missing evidence is empty, and no higher-precedence condition exists. |
| request changes | At least one gate is `fail` or one complete non-blocking `Major` Finding exists, and no blocking or insufficient-evidence condition takes precedence. Every `Major` requires changes; `Minor`/`Nit` alone never does. |
| block | A complete `Blocker` Finding or any complete Finding with `Merge blocker: true` exists. A failing gate alone does not justify `block`. |
| insufficient evidence | At least one gate is `insufficient_evidence` or the Execution Envelope shows an incomplete review, and no blocking Finding takes precedence. Keep control-only gaps in the Envelope. |

Reject a lower-precedence decision when a higher-precedence condition exists. Also reject `approve with comments` as an empty alias for a clean `approve`, and reject `request changes`, `block`, or `insufficient evidence` when their defining condition is absent.

## Output

Use the shared Execution Envelope from docs/execution-envelope-contract.md for route/evidence/stop/next-action control. If present, `review_decision` must match the requested Decision after replacing spaces with underscores.

~~~text
Baseline review:
- Gate: review-ai-quality
- Status: pass | pass_with_comments | fail | insufficient_evidence
- Evidence: non-empty checked target/evidence

Additional required gates:
- <gate>: status=<pass|pass_with_comments|fail|insufficient_evidence>; evidence=<non-empty text>; signals=<comma-separated exact signal IDs>

Missing evidence:
- {"gate_id":"<exact insufficient_evidence gate>","missing_input":"<non-empty missing input>","affected_judgment":"<non-empty affected judgment>","next_check":"<non-empty next check>"}

Findings:
- Finding ID:
  Severity:
  Merge blocker:
  Practical impact:
  Trigger or failure trace:
  Evidence location:
  Required post-fix condition:
  Category: optional

Decision:
- approve | approve with comments | request changes | block | insufficient evidence
~~~

Missing evidence is a closed canonical JSON-line inventory. Emit exactly one record with exactly the four named string fields for every `insufficient_evidence` gate in gate order; emit no record for any other gate. Unknown or duplicate gate IDs, partial coverage, missing or extra fields, and `- none` mixed with records are invalid. Use `- none` only when no gate is insufficient. Use `- none` for empty Additional required gates or Findings. Do not emit skipped-heavy or empty category sections. Complete applicability and route deviations remain diagnostic/debug output only.

When a merge claim requires stable traceability, reference the current Review decision, implementation subject, evidence, blockers, and accepted risks under docs/lifecycle-traceability-contract.md without copying their content.

## Exit criteria

- A final decision was explicitly requested.
- Exactly one baseline result is present.
- Every required additional gate is represented by current result or explicit insufficient evidence.
- Findings are complete, impact-ordered, and not hidden.
- Missing evidence prevents approval.
- The final decision is explicit and this gate is last.
- Ordinary output contains no empty category or skipped-heavy boilerplate.

## Failure modes

| Failure | Correction |
|---|---|
| Final gate runs by default | Require an explicit final-decision request. |
| Approval without baseline | Return insufficient evidence or capability_missing. |
| Missing gate treated as skipped | Keep the decision insufficient. |
| Lower-level pass overrides specialized failure | Apply specialized/risk precedence. |
| Category output hides merge consequence | Use one impact-ordered finding inventory. |
| Follow-up removes current blocker | Keep the blocker in Findings until resolved. |
| Unknown becomes pass | Unknown remains insufficient evidence. |
