# Agent Spectrum Kernel Workflow Examples

## Choose a task

In your project, start with a problem like “When a save fails I lose my draft. Fix it.” Use the last column when you want to pick a method or limit the scope. Follow the first column for details.

| When you want to… | Start with | Look for | To go further |
| --- | --- | --- | --- |
| [Decide what to build](../skills/grill-design/references/prototype.md) | Quotes are slow. Should we cache prices? | Where the time goes and who decides how fresh a price must be | Prototype deduplication and batching on the same inputs. Compare only. Leave product code unchanged. |
| [Resume an open decision](decision-support.md) | Restore a draft tomorrow, including a partly entered date. | The agreed scope, the remaining investigation and when to resume | Check which question reappears at UI design and compare actual results with the agreed examples. |
| [Implement a feature](#2-new-feature) | Let me save a draft and pick up where I left off. | Expected behavior, a patch and evidence that resuming works | Show the save and restore scenarios first. Preserve the existing storage format. |
| [Investigate a bug](#3-bug-with-unknown-root-cause) | Clicking twice creates duplicate orders. Fix it. | Reproduction, cause and behavior before and after the fix | Separate retries from double clicks. Cover both with regression tests. |
| [Check quality](../skills/test-first-verification/references/engineering-checks.md) | Review this change for double booking of the last seat. | Any conflicting sequence found, coverage and remaining risks | Search the state space for counterexamples. Replay the sequence against the implementation and report the two results separately. |
| [Understand a system](architecture/README.md) | Where is the amount determined between order and invoice? | A path through the code, owners and supporting specifications | Compare two responsibility boundaries at C4 Component level. Write a guide for the next maintainer. |
| [Improve performance](../skills/doubt-driven-development/references/measurement.md) | Make search faster. | Bottleneck, before and after measurements, variation | Repeat each change alone and in combination under the same load. Reject variants that change the results. |
| [Reuse knowledge](../skills/review-code-health/references/prevention.md) | Help us catch this recurring issue in our next review. | Cause, prevention options and a lesson worth retaining | Test a guard against past violations and valid examples. Propose a record of its scope and exceptions. |
| [Improve how you develop](supervised-instruction-loop.md) | Our project reviews keep missing problems. How can we improve? | A candidate, comparison conditions and evidence for an adoption decision | Draft a project-specific skill, plan a comparison with our current method on identical tasks and show how to adopt or restore it. |

**What you need.** Start with `daily` for the first six rows and for investigating prevention in the current code. For durable knowledge or skill evaluation, select the relevant capabilities with `organizational` or a custom installation. Model runs need a configured provider and spending authorization. The prototype, state exploration and repeated measurement examples are included in npm 2.2.0. A model check covers only the modeled conditions. Check the implementation separately.

**Keep control.** If the code checks availability before it confirms the booking, comparing two prototypes might show which design prevents duplicates. The agent can explain the extra test environment needed at that point. You can decline that experiment, ask for existing regression tests only and still get independent work done. Required safety and verification checks remain in force. If the available tests fall short, expect the reason and the affected conclusion.

**Missing a capability?** With `daily`, a fix and its tests can proceed even if a separate request to save a lesson for future reviews must wait. To add that capability, [plan the change, review it and explicitly apply it](npm-distribution.md#plan-and-apply-installation). Retained files do not enable unselected skills.

**Ask for detail when useful.** Expect results, decisions, important checks, limitations and any approval needed. Ask “Which alternatives did you compare, and why?” or “Which skills did you select, and which checks actually ran?” Selection alone is no evidence of execution. You can combine selected skills with available project-specific guidance and specialist tools.

For implementation details see the [Skill Matrix](skill-matrix.md), [Routing Model](routing-model.md) and [Japanese recipes](prompt-recipes-ja.md#目的から選ぶ). The examples below show the underlying workflows and output contracts.

## Responsibility-plane example

```text
Ordinary implementation or review
-> execution + control planes
-> finish with current-task evidence and follow-ups
-> do not update a ledger merely because the task completed

Explicit request to preserve a reusable lesson
-> identify destination, evidence boundary, owner, and stop condition
-> enter the knowledge plane through the matching lifecycle Skill
-> keep any unresolved current-task blocker in the original review or implementation artifact
```

## 0. Natural work request routing

User request:

```text
このチケットを進めて
```

Workflow:

```text
operating-mode-router when the operating layer is unclear
skill-router for delivery/quality work
then the smallest selected workflow
```

Expected output shape:

In this example the ticket leaves a business choice open, and the selected installation includes the referenced domain ledger. If the ticket already defines the outcome, proceed within scope. A ticket alone never requires a knowledge write.

[Direct execution and protected stops](execution-envelope-contract.md#emission-classes) require one inline record. For an ordinary completion the managed Codex runner saves the validated record as a sidecar. Use `--diagnostic-envelope` on that runner for an explicit diagnostic view. A concise summary cannot replace a required record or supply missing execution evidence.

Execution Envelope:
```json
{
  "schema_version": "1.0.0",
  "route": { "work_mode": "要件確認", "operating_mode": "delivery_quality", "user_facing": "既存要件とrepo根拠を確認する", "internal": { "primary": "requirement-grill", "secondary": ["domain-rule-ledger"], "next_if_resolved": "work-package-compiler" } },
  "evidence_status": { "checked": ["issue body", "relevant README/docs"], "missing": ["business decision"] },
  "stop_reason": { "status": "human_decision", "details": ["unresolved human-owned business decision remains"], "human_decision_required": ["business outcome"], "stop_if": ["business decision remains unresolved"] },
  "next_action": "request the unresolved business decision"
}
```

Expected behavior:

- Do not require the user to name `requirement-grill`, `work-package-compiler`, or any other skill.
- Keep the internal route explicit for review and debugging.
- Do not auto-run the whole chain when a human-owned decision remains.

## 1. Trivial edit

User request:

```text
Change the button label from "Submit" to "Save". Do not touch unrelated files.
```

Workflow:

```text
AGENTS.md only
```

Expected behavior:

- Edit the localized file.
- Avoid refactor or formatting churn.
- Run focused verification if cheap.
- Report changed/verified/not verified.

## 2. New feature

User request:

```text
Add export-to-CSV for the task list.
```

Workflow:

```text
spec-driven-development
test-first-verification selects Compact Proof or Formal Verification Contract
controlled-implementation
test-first-verification for evidence
```

Expected output before implementation:

```text
Requirement Contract tasks__csv-export--requirement (when business decisions are not already stable):
- owns business actor/object/outcome and policy boundaries

Spec tasks__csv-export--specification:
- upstream refs: tasks__csv-export--requirement
- observable behavior delta
- acceptance criteria

Work Package tasks__csv-export--work-package:
- upstream refs: tasks__csv-export--requirement, tasks__csv-export--specification
- allowed/forbidden scope
- ordered tasks, dependencies, stop conditions, expected evidence

Selected proof:
- use Compact Proof only when all localized eligibility facts are evidenced and no formal trigger exists
- otherwise use Formal Verification Contract tasks__csv-export--verification with stable obligations

Implementation Contract tasks__csv-export--implementation-record:
- upstream refs: tasks__csv-export--work-package and the selected proof artifact
- implementation-only decisions
- actual change boundary, evidence refs, limitations, handoff state
```

Implementation must stay inside the agreed first slice.

Unchanged fields are inherited by reference. If an acceptance criterion, scope boundary, assumption, or proof obligation changes, emit an explicit delta with its decision evidence. See `docs/lifecycle-artifact-contract.md`.

## 3. Bug with unknown root cause

User request:

```text
The dashboard sometimes shows stale data after refresh. Fix it.
```

Workflow:

```text
doubt-driven-development
test-first-verification selects Formal Verification Contract for reproduction/regression
controlled-implementation
test-first-verification for regression proof
```

Expected behavior:

- Do not assume cache is the cause.
- Generate alternative hypotheses.
- Reproduce or identify evidence.
- Add regression verification where feasible.
- Downgrade claim if reproduction is unavailable.

## 4. Requirement-to-Rule Loop

User request:

```text
Find the next change that would reduce manual business decision work without collapsing responsibility boundaries.
```

Workflow:

```text
next-best-change-finder
requirement-grill
work-package-compiler for the scope whose required business decisions are resolved
review-router starts review with one review-ai-quality baseline
review-domain-impact only for a business change matching a registry signal such as business_rule_change
review-to-rule-compiler after review when rule candidates appear
domain-rule-ledger only for explicitly accepted durable rule updates
```

Expected behavior:

- Rank candidates by evidence, value, risk reduction, tractability, and verification feasibility.
- Treat candidates as hypotheses until selected or clarified.
- Produce a Requirement Contract before compiling an agent task.
- Hold only work that depends on an unresolved business decision. Continue independent, authorized scope.
- Keep unchanged business rules as review context. If the evidence cannot establish preservation, mark the affected judgment insufficient.
- Use confirmed or verified domain rules as constraints; use hypothesis rules only for questions.

## 4.1 Complete, partial, compact, and changed chains

Canonical behavior:

- Complete: Requirement -> Spec -> Work Package -> Verification -> Implementation, using artifact refs rather than repeated prose.
- Partial: start with the artifact actually required; do not synthesize missing upstream artifacts.
- Compact: one localized change block may keep decision, behavior, scope, proof, and implementation decisions distinguishable.
- Changed assumption: record target ref, field, previous/new value, reason, and decision evidence.
- Contradictory: stop and report conflicts; do not silently select one upstream value.

Executable fixtures live in `docs/fixtures/lifecycle-artifact-chains-v2.json`.

## 4.2 Implementation-to-review trace

Use traceability only for the merge claim that needs it:

```text
tasks__csv-export--specification@1#escape-commas
  -> tasks__csv-export--verification@1#verify-escaping
  -> tasks__csv-export--evidence@1#escape-commas

tasks__csv-export--implementation-record@1#format-csv
  -> tasks__csv-export--review@1
  -> tasks__csv-export--claim-merge
     subjects: tasks__csv-export--implementation-record@1#format-csv
     evidence: tasks__csv-export--evidence@1#escape-commas
     applicable: implementation, review
     required: tasks__csv-export--implementation-record@1#format-csv, tasks__csv-export--review@1#approve-export
     status: supported
```

The Review record references the acceptance, change, and evidence; it does not copy their prose. If `tasks__csv-export--specification` advances to revision 2, the revision-1 merge claim becomes stale until reviewed again.

## 4.3 Review-to-release trace

```text
tasks__export-release--review@2#manual-rollback
  accepted_by: release owner
  accepted_stage: review

tasks__export-release--release-readiness@1
  checks: report, owner-approval, rollback-plan
  -> tasks__export-release--claim
     evidence: tasks__export-release--evidence@1#ci-pass
     accepted risk: tasks__export-release--review@2#manual-rollback
     applicable: acceptance, verification, review, approval, rollback
     required: exact current item ref for each applicable type
     status: supported
```

`tasks__export-release--evidence@1#ci-pass` must reference, directly or transitively through current `upstream_refs`, the exact acceptance and verification items it supports. Co-locating disconnected refs in `tasks__export-release--claim` is invalid.

When an Evidence artifact contains multiple evidence items, each item owns its support edges. `payment` cannot inherit `export` mappings merely because both live in one artifact. Completion, merge, and release subjects must also match their claim-type contract and connect to the required refs.

Every required review item, blocker, and accepted risk connects to the claim subject; an implementation subject matching only its implementation required ref is insufficient. Reference identity uses a structured tuple, so `@` or `#` inside IDs cannot create key collisions.

A release claim with missing evidence emits one structured record per gap:

```text
gap_type: approval
required_by_claim: tasks__export-release--claim
missing_item_ref: tasks__export-release--release-readiness@1#owner-approval
stage: release
```

The five release types remain distinct: acceptance, verification, review, approval, and rollback. A partial chain without a claim is valid; adding a claim activates only its explicitly applicable types. A trivial exemption requires observed scope/claim/gate facts and never bypasses approval, rollback, or a required gate. See `docs/lifecycle-traceability-contract.md` and `docs/fixtures/lifecycle-traceability-chains-v2.json`.

## 5. Design review / “grill me”

User request:

```text
Grill me on this plan: move user preferences from local storage to server-side profile.
```

Workflow:

```text
grill-design
grill-with-docs
risk-gate if migration/security/external effects appear
```

Expected behavior:

- State the requested stopping point. Follow only branches that can change this decision. After each reply, stop with a confirmation example or carry unresolved work to its owner and checkpoint.
- Ask one gating question at a time.
- Answer from repo/docs where possible.
- Produce decision summary, non-goals, acceptance criteria, and failure modes.

## 6. Application boundary decision

User request:

```text
This feature fetches account settings, updates local workflow state, and maps API errors. Decide where the facade/usecase/repository/mapper boundaries should live.
```

Workflow:

```text
application-boundary-architecture
adr-review if hard-to-reverse or record-worthy
grill-with-docs if docs/domain/ADR terms matter
```

Expected behavior:

- Inspect touched files, direct imports, nearby tests, public APIs, data access patterns, and error handling.
- Decide the smallest boundary that separates ownership, side effects, DTO/error trust boundaries, and async lifetime.
- Avoid adding pass-through layers that name no real policy.
- Report boundary decision, violations, smallest compatible change, and verification.

## 7. PR review

User request:

```text
Review this PR and decide whether it can merge.
```

Workflow:

```text
review-router
one review-ai-quality baseline
exact-signal additional gates, including review-architecture-impact, review-output-quality, and review-adversarial-risk when applicable
review-final-merge-gate
```

Expected output:

```text
Baseline review:
- Gate: review-ai-quality
- Status: pass | pass_with_comments | fail | insufficient_evidence
- Evidence: target and applicable evidence checked

Additional required gates:
- <gate>: status=<pass|pass_with_comments|fail|insufficient_evidence>; evidence=<non-empty text>; signals=<comma-separated exact signal IDs>

Missing evidence:
- {"gate_id":"<exact insufficient_evidence gate>","missing_input":"<non-empty missing input>","affected_judgment":"<non-empty affected judgment>","next_check":"<non-empty next check>"}

Findings:
- Finding ID, severity, merge blocker, practical impact, trigger/failure trace, evidence location, required post-fix condition

Decision:
- approve | approve with comments | request changes | block | insufficient evidence
```

Omit `Decision` unless a final merge decision was requested. Emit exactly one canonical closed four-field Missing evidence JSON line per `insufficient_evidence` gate in gate order. Unknown or duplicate gate IDs, records for non-insufficient gates, partial coverage, missing or extra fields, and `- none` mixed with records are invalid. Use `- none` for Missing evidence only when no gate is insufficient; use it for other empty sections and omit skipped-gate/category boilerplate.

## 8. Handoff to another agent

User request:

```text
Create the next Codex task from this state.
```

Workflow:

```text
handoff-generation
ask.claim-evidence-status@1.0.0 inline
evidence-ledger only if a closed formal-audit trigger applies
```

Expected output:

```text
Task:
Context:
Allowed scope:
Forbidden scope:
Expected output:
Verification:
- Completed checks and results
Unverified evidence:
- Gaps and the checks that would close them
```

Keep stop conditions in `stop_reason.stop_if` and reference the single execution record. See the [CSV handoff](../examples/06-handoff-to-agent.md).

## 9. Full-layer reusable intelligence extraction

User request:

```text
F-A still blocks this PR because export lacks a permission check. F-B was resolved by adding the missing denial test for imports. Preserve the recurring verification lesson from F-B only.
```

Workflow:

```text
review-router keeps F-A in the current PR review
review-finding-compiler checks the resolution, evidence and reuse request for F-B
verification-pattern-ledger receives the evidence expectation from F-B
improvement-ledger only when non-blocking follow-up work needs tracking
```

Expected behavior:

- Keep F-A in the review output. Hold F-B alone if its resolution or separate tracking cannot be verified.
- Classify evidence status and repeat pattern.
- Route domain/business rules to `review-to-rule-compiler`.
- Route implementation shape to `engineering-pattern-ledger`.
- Route verification expectation to `verification-pattern-ledger`.
- Record false-positive risk and suppression rules.
- Do not enforce hypothesis entries.

## 10. Engineering capability evaluation

User request:

```text
Evaluate whether this project has reusable engineering intelligence for verification and review.
```

Workflow:

```text
operating-mode-router -> observability_metrics -> engineering-capability-evaluation
```

Expected behavior:

- Score capability only from evidence-backed assets and outcomes.
- Separate breadth, reliability, autonomy, evidence quality, and human dependency.
- Keep `Unknown`, stale, contradicted, and insufficient-evidence areas visible.
- Do not claim human-equivalent capability or replace task-level verification/review gates.

## 10.1 One-task Skill effectiveness evaluation

User request:

```text
Evaluate whether the selected Skills helped this completed task.
```

Workflow:

```text
operating-mode-router -> observability_metrics
skill-effectiveness-evaluation
evidence-ledger only when a closed formal-audit trigger applies
```

Expected output:

```text
Skill effectiveness evaluation:
- Scope: one_task_workflow_retrospective
- Subject: workflow_and_artifacts
- Native observations: closed-catalog finding, requirement, claim, route_decision, token, duration, artifact, or measured rework with catalog unit/definition and measurement evidence refs
- Effect: direct catalog rule or same-unit reference, delta, materiality threshold, rule ref, and effect evidence; impact is derived
- Unknown / unavailable measurement or effect: null/unknown fields plus explicit limitation
- Dimensions: outcome_quality, false_positive_control, safety, routing_quality, evidence_quality, overhead, reuse_value
- Classification: effective | neutral | excessive | harmful | insufficient_evidence
- Recommendation: expand | retain | simplify | stop | insufficient_evidence
- Recommendation scope: next_similar_task_workflow_only
- Authority implied: false
```

Do not invent a metric, produce a task-effectiveness average, or infer quality
or effect from overhead. An observed resource value without comparison evidence
has unknown effect. Any
harmful dimension yields `stop`; missing evidence remains
`insufficient_evidence`. This one-task result is separate from adoption trends,
capability maturity, benchmark scoring, external outcomes, and Portfolio
authority.

## 11. MR/PR README generation

User request:

```text
Create a PR README that explains this change for human review and future AI reuse.
```

Workflow:

```text
mr-readme-generation
adr-review if hard-to-reverse architecture decisions appear
review-router only if a merge decision is requested
```

Expected output:

```text
MR/PR README:
- Path: docs/pr/<branch-or-pr>.md
- Created or updated: created
- Evidence reviewed: diff, changed files, issue/PR description, nearby docs/tests
- Evidence gaps: ...
- ADR status: none | new ADR candidate | existing ADR update candidate
- Review decision emitted: no
- Follow-up skills: ...
```

## 12. Angular stack implementation overlay

User request:

```text
Implement this Angular routed form. Use the Angular overlay only for Angular-specific constraints.
```

Workflow:

```text
spec-driven-development or controlled-implementation as selected by skill-router
angular-implementation-architecture as stack overlay
test-first-verification for Angular verification supplement
```

Expected overlay output:

```text
Angular implementation overlay:
- Angular surface: routed page, form, provider, template
- Existing Angular pattern: ...
- State owner: ...
- Provider / DI scope: ...
- Async lifecycle: ...
- Template / form impact: ...
- DOM / security impact: ...
- SSR / hydration impact: ...
- Constraints for controlled-implementation: ...
- Verification supplement for test-first-verification: ...
- Stop conditions: ...
- Evidence: ...
```

## 13. Implementation context generation

User request:

```text
Create reusable implementation context for this repository so future feature work does not rediscover stack commands and conventions.
```

Workflow:

```text
implementation-context-generation
repository-orientation for repo facts before drafting context
```

Expected output:

```text
Implementation context generation:
- Path: docs/ai/implementation-context.md
- Created or updated: created | updated
- Stack inventory: ...
- Commands found: ...
- Implementation patterns found: ...
- Test patterns found: ...
- Boundary rules found: ...
- Hypotheses needing confirmation: ...
- Unknowns: ...
- Stack overlays detected: ...
- Stop conditions: ...
- Update triggers: ...
```
