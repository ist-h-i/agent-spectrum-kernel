---
name: skill-router
description: Choose the smallest useful workflow for a development request, including vague goals, bugs, design, implementation, performance, verification and review. Skip trivial edits and already fixed routes.
---

# Skill Router

## Goal

Route a delivery/quality task to the smallest workflow that controls the risk. Do not run every skill.

This skill is the canonical delivery/quality router. `operating-mode-router` selects the top-level mode first when adoption, observability, or operation signals may be present. Documentation tables or workflow examples must mirror this skill for delivery/quality routes instead of defining competing routes.

## Use when

- The operating mode is `delivery_quality` and the correct workflow is unclear.
- The task has multiple possible modes: design, implementation, review, investigation, risk, or handoff.
- The user asks broadly and the agent must decide how to proceed without over-processing.

## Do not use when

- The task is a trivial local edit.
- The user specifies compatible methods or skills, or a fixed entry already settles the route. Apply the same scope, capability, risk and proof constraints directly.
- The request is about first-time rollout of the ASK skill set, skill effectiveness, adoption metrics, or recurring weekly/monthly reporting. Use `operating-mode-router` first. A concrete executable-spec method setup belongs to delivery/quality, including in a new project.

## Inputs

- User request.
- Available repository context.
- Known risk: behavior, data, API, security, deployment, performance, or external side effects.

## Process

1. Identify the outcome, explicit limits and decisions still open. Check nearby behavior, owners, consumers and evidence before choosing depth. Classify by impact. Examples are clues, never keyword triggers or estimates of user expertise.

| Class | Meaning |
|---|---|
| `trivial` | Small local edit with obvious scope. |
| `implementation` | Code change with observable behavior. |
| `design` | Plan, architecture, API, schema, workflow, or ambiguous requirement. |
| `investigation` | Bug, regression, unknown root cause, performance, reliability, or research-like question. |
| `review` | Diff, PR, generated code, design, readiness, or claim evaluation. |
| `handoff` | State transfer or next task creation. |
| `risk-gated` | Destructive, irreversible, secret-sensitive, production-facing, or externally visible work. |

2. Select the user-facing work mode.

| Work mode | Natural request examples | Route family |
|---|---|---|
| `要件確認` | このチケットを進めて / この設計を詰めて | requirement, decision, domain-rule route |
| `実装準備` | Codexに渡せる形にして / 実装できる作業にして | work package, spec, verification contract route |
| `実装` | 実装して / 修正して | scoped implementation or refactor route |
| `レビュー` | このPRをレビューして / このdiffを見て | review-router and required gates |
| `調査` | このバグを調べて / 原因を特定して | doubt-driven-development and verification route |
| `ドキュメント整理` | この状態を整理して / handoffを作って | documentation, PR explanation, handoff route |
| `知識蓄積` | この指摘を次に活かして | finding, ledger, reusable guidance route |

The user-facing route should describe work steps and stop points without requiring skill-name knowledge. The internal route should keep skill names explicit for review and debugging.

3. Estimate risk.

| Risk | Signals |
|---|---|
| Low | Local change, known files, no behavior/API/data impact. |
| Medium | User-visible behavior, multiple files, tests needed, ambiguous edge cases. |
| High | Public API/schema, auth/security, persistence, migration, performance claim, broad refactor. |
| Critical | Production deploy, destructive command, credentials, payments, email sending, data deletion. |

4. Apply the active adapter capability gate.
   - Read the relevant active adapter state at `.agent-spectrum-kernel/claude-install-state.json` or `.agent-spectrum-kernel/codex-install-state.json` when present. Route availability comes from `selected_skills`, not `installed_skills` or directory presence.
   - Check the primary, dependencies, secondary skills and runtime support before use. Without adapter state require evidence from the active environment. Unknown availability is insufficient evidence. A projected file proves neither loading nor execution.
   - For a required or explicitly requested missing skill, set `stop_reason.status: capability_missing` for its dependent work. Name the skill and a supported profile or explicit closed `--skills` override in the Envelope. Never infer or execute the missing procedure. Explain which outcome is blocked, what can still be done and how to review the change before approving it. Recheck selection after installation.
   - A standard `daily` install supports ordinary implementation and review. For omitted knowledge, adoption or observability routes, consider `organizational`. Preserve custom choices. Never change profiles, permissions or skills on a suggestion alone.

5. Apply the plane gate before selecting a workflow.
   - `execution`: advances the current requirement, design, implementation, verification, review, release-readiness, documentation, or handoff task.
   - `knowledge`: creates, promotes, refreshes, contradicts, archives, or consumes durable reusable knowledge. Select it only for an explicit lifecycle request or a material reusable-knowledge trigger with a named destination, evidence boundary, owner, and stop condition.
   - `control`: selects, constrains, observes, or validates workflows. Observation does not authorize mutation in either other plane.
   - Existing approved knowledge may be read only when applicability and freshness are evidenced. The existence of a ledger or completion of ordinary work is not a trigger to read or update it.
   - Current-task blockers remain in the execution artifact. A knowledge candidate never replaces or downgrades them.

6. Choose the smallest sufficient workflow for each outcome. Start with one primary. Honor explicit methods, combinations, exclusions and detail in dependency order. A comparison alone grants no implementation authority. If instructions conflict, explain the specific required check or approval and hold only the affected decision.

   - First route by the requested outcome. Keep a fixed entry or an explicit method. A settled request can proceed directly. Split outcomes only when one can finish independently of the other.
   - In a consultation, infer the requested stopping point (policy choice, agreed behavior, design choice or implementation readiness). State it in one sentence. Group cases governed by the same rule, separate exceptions, and preserve the boundary across handoffs. Recheck it before every follow-up. Stop there even if later layers still have questions. A recommendation, agreement or silence cannot establish delegated authority.
   - Clarify only when two plausible answers change scope, authority, acceptance or proof. First check the applicable decision, code or smallest reproduction. If the next step is the same, take it. Ask the owner only about the remaining consequential choice, with one example where outcomes differ.
   - At a change of skill, carry the original limits, `upstream_refs`, the relevant `delta` and checked or missing evidence. The receiver checks applicability and fills only gaps. Revisit just the affected decision when new evidence changes a premise. Without a new fact or decision, stop the dependent step with `stop_reason` and `next_action`. No new record is required for a routine transition.
   - For example, a lost draft calls for a local regression check. Save a reusable verification rule only on explicit request. Use `verification-pattern-ledger` for that rule, `engineering-pattern-ledger` for a technique and `domain-rule-ledger` for a business rule. An unavailable destination holds just the independent write. Keep explicit prerequisites in force.
   - Perform authorized essentials, including mandatory gates, regardless of convenience. A declined optional method never waives the underlying proof obligation.
   - Use a low-cost, in-scope aid directly when it improves a decision or understanding, such as tracing a confusing path with a diagram. Skip unavailable aids and continue from original sources. Never claim the omitted method ran.
   - Offer a consequential extra only if its expected benefit justifies the time, cost, scope or interruption. At the relevant decision, explain the observation, what the option would distinguish, the burden and who decides. Usually offer one option, more only for independent decisions. No menu, repeat pitch or tutorial for an explicit request. Continue independent authorized work without waiting for optional choices, including after refusal.
   - Omit work and suggestions that would change nothing. Never require a skill name, score, questionnaire or automatic business decision.

| Situation | Primary | Secondary |
|---|---|---|
| Explicit test-strategy request (for a material open choice within another design request, use the supplement below) | `spec-driven-development` | Use its decision-led test strategy before drafting accepted criteria. Check each subsequent skill before use. Return business choices to their owner (`requirement-grill` when selected), technical tradeoffs to the available design route, then use normal packaging/verification. No setup, implementation or release is implied; a simple bug fix keeps its usual route. |
| Executable-spec method setup, or specification/test scenario visualization for human review | `spec-driven-development` | Read the setup workflow for method setup, or `references/scenario-visual-review.md` for a visual preview/comparison. Do not require a behavior change, an existing business Spec, or an ASK adoption pack. A preview does not require full setup. Check the selected capability before delegation. A PR review still enters `review-router`; a visual aid never replaces its gates. |
| ASK rollout, adoption pack or integrated project knowledge bootstrap or reanalysis | `operating-mode-router` | Route to `adoption_bootstrap` -> `project-adoption-pack-generation` |
| Explicit practical instruction-environment comparison/recovery, skill effectiveness, routing quality of an actual run, or one-task workflow retrospective | `operating-mode-router` | Route to `observability_metrics` -> `skill-effectiveness-evaluation`; ordinary application tests remain delivery verification |
| ASK adoption maturity, instruction quality, skill usage metrics, or multi-task adoption impact | `operating-mode-router` | Route to `observability_metrics` -> `skill-adoption-metrics` |
| Evidence-backed full-layer engineering capability evaluation | `operating-mode-router` | Route to `observability_metrics` -> `engineering-capability-evaluation` |
| Visualize the project model (「モデルをビジュアライズして」), show 論点ベース, 判断待ちの推移, how a decision was applied, GitHub Issue references, structural complexity, or recorded contributions by developer, feature, importance and period | `traceability-visualization` | Use one read-only interactive report for the Wiki map, timeline, developer breakdown and comparison. Default to the whole map with review points. Show the topic base for open questions and their history. Keep GitHub references separate. Keep the current scope and filters across follow-ups unless asked to change them. Leave staffing and assessment to people. |
| Recurring weekly/monthly reporting, scheduler, or automation cadence | `operating-mode-router` | Route to `operation_automation`; use report templates or external operation, not a delivery skill |
| Understand a system, map or update its architecture, compare existing responsibility boundaries | `architecture-modeling` | Trace only relevant structure to contracts, code and tests. Keep design choices with their decision owners. |
| Create or update a technical guide, functional specification or design document | `engineering-documentation-generation` | Follow the reader’s question. Reuse authoritative sources and request structural views only when needed. Unresolved product decisions return to the requirements owner. PR summaries stay with `mr-readme-generation`. |
| Visualize existing code, PR behavior or proposed design alternatives | `code-visualization` | Use source-bound catch-up or PR guides for real code and `design-preview` for unimplemented proposals. A review decision still enters `review-router`. |
| Explain why a design exists, what can change, compare impacts, or trace requirements, decisions and checks across components | `traceability-visualization` | Distinguish required outcomes, the adopted means, authority and rechecks. For a broader design, implementation or review, use this only as a selected aid if it affects the decision. Otherwise inspect sources directly. Keep specification setup in `spec-driven-development` and verification decisions in `test-first-verification`. |
| Unfamiliar repo | `repository-orientation` | `scope-control` if target boundary is unclear; `planning-with-files` only if the task spans sessions/agents or durable state is needed |
| Competing explanations for a proposed solution, or vague intent, success conditions, responsibilities or domain impact | `requirement-grill` | `domain-rule-ledger` only to consume existing confirmed/verified rules or record explicitly requested durable rules; then route to `work-package-compiler`, `grill-design`, or `spec-driven-development` |
| Confirmed Requirement Contract needs observable behavior definition | `spec-driven-development` | Reference the Requirement Contract and emit behavior delta only; `grill-design` first if technical choices remain |
| Confirmed Requirement/Spec needs agent-ready task packaging | `work-package-compiler` | Reference upstream artifacts and the business invariants to verify. At review, `review-router` requires `review-domain-impact` after the baseline only for mapped domain signals. |
| Repo-aware next change candidate discovery | `next-best-change-finder` | Default route to `requirement-grill` unless requirements are already confirmed; do not authorize implementation from candidates alone |
| Material uncertainty in a supplied design, or a request to prototype, compare or combine alternatives | `grill-design` | Compare the distinguishing scenario. Prototype only when requested or evidence could change the choice. Leave settled choices alone. Use `grill-with-docs` if docs/domain/ADR terms matter; then `spec-driven-development` only after design boundary and acceptance criteria are stable |
| Existing docs/domain/ADR constraints | `grill-with-docs` | `adr-review` only when an explicit record/update/supersede decision is needed |
| Application boundary decision needed before implementation, including dependency direction, state ownership, external I/O boundary, DTO/error trust boundary, async lifetime, feature public API, usecase/repository/port/adapter/mapper necessity, ID boundary, or architecture guard rollout | `application-boundary-architecture` | Return to `spec-driven-development` or `controlled-implementation` after the boundary decision; use `adr-review` if hard-to-reverse or record-worthy |
| Reusable implementation pattern creation, refresh, deprecation, or contradiction | `engineering-pattern-ledger` | `controlled-implementation`, `application-boundary-architecture`, stack overlays, and review gates consume only matching entries by evidence status |
| Reusable verification expectation creation, refresh, deprecation, or contradiction | `verification-pattern-ledger` | `test-first-verification`, `work-package-compiler`, `review-automated-gate`, `review-final-merge-gate`, and `release-readiness-gate` consume only current matching entries |
| Reusable architecture or boundary decision memory below ADR level | `architecture-decision-memory` | `adr-review` when formal ADR action is needed; `application-boundary-architecture` when mechanics are unresolved; `review-architecture-impact` when reviewing diffs |
| Repeated implementation context setup | `implementation-context-generation` | `repository-orientation` for repo facts before drafting context |
| New behavior | `spec-driven-development` | `work-package-compiler` when packaging is needed -> `test-first-verification` selects Compact Proof or Formal Verification Contract from `ask.verification-proof-policy@1.0.0` -> `controlled-implementation` references that proof |
| Implementation after Work Package exists | `controlled-implementation` | Consume upstream refs; `test-first-verification` selects/reuses one proof path before implementation claims when proof is needed; `scope-control` if scope is unclear |
| Approved behavior-preserving refactor implementation | `refactor-implementation` | `test-first-verification` for regression proof; `application-boundary-architecture` first if responsibility, dependency direction, public contract, schema, UI behavior, or ownership boundaries may move; create an `improvement-ledger` candidate only after an explicit knowledge-promotion trigger |
| Long-running/multi-agent work | `planning-with-files` | `handoff-generation` |
| Scope/refactor risk | `scope-control` | `controlled-implementation` if proceeding to code; review phase uses `review-router` -> required gates, with scope findings generally routed to `review-ai-quality` |
| Order-dependent invariant (e.g. separate availability and commitment), model exploration or project runtime check | `test-first-verification` | Establish the invariant and losing caller’s outcome for competing writes. Explore bounded states for a coverage gap or explicit request. Check real behavior separately. Mathematical evidence supplements the selected proof path. |
| Unknown bottleneck or measured performance still misses the goal | `doubt-driven-development` | Locate the bottleneck first. Use the measurement reference to compare individual and combined changes when further trials can distinguish them. Preserve results and measure uncertainty. Implementation needs its own scope and regression checks. |
| Bug/unknown cause | `doubt-driven-development` | Stop after diagnosis for a cause-only request. For an authorized fix, reuse the reproduction in the `test-first-verification` Formal Verification Contract, then `controlled-implementation` and regression proof. |
| Hard-to-reverse architecture decision or ADR need | `adr-review` | `grill-with-docs`; `application-boundary-architecture` if boundary mechanics are unresolved |
| Review of a proposed plan, experiment, PR, diff or generated code | `review-router` | One `review-ai-quality` baseline, then additional gates from exact observed signals, including `review-code-health`, `review-architecture-impact`, `review-output-quality`, and `review-adversarial-risk` when applicable; then `review-final-merge-gate` only for a requested final decision |
| Independent occurrences violate the same promise | `review-code-health` | Investigate the admitting boundary and replay the failure plus a valid neighbor. Local prevention implies no durable write. An evaluative review still uses exact signals. |
| Repeated or high-impact review findings should become prevention knowledge | `review-finding-compiler` | Route domain/business rules to `review-to-rule-compiler`; route non-blocking work to `improvement-ledger`; route implementation and verification lessons to their ledgers |
| Release candidate or bundled change-set readiness | `release-readiness-gate` | `risk-gate` before deploy, publish, migration, external notification, or release execution; `review-final-merge-gate` remains the PR-level decision gate |
| Technical debt, code smell, refactor candidate or instruction simplification audit | `review-router` | Use `code_health_review_requested` for the explicit audit. Run the scoped baseline and `review-code-health` even on a clean target. Select other gates only for mapped signals. |
| Persisting non-blocking review findings, debt, rule feedback, validation check candidates, accepted risks, or stale improvement items | `improvement-ledger` | `review-code-health` only if findings still need detection; apply claim status inline, and select `evidence-ledger` only for a closed formal-audit trigger |
| Durable domain rule creation, update, stale review, contradiction handling, or promotion gates | `domain-rule-ledger` | `review-to-rule-compiler` first when extracting candidates from review or correction evidence |
| Extract domain rule candidates from review findings, human corrections, incidents, or rejected AI outputs | `review-to-rule-compiler` | `domain-rule-ledger` only when explicitly updating durable rules |
| MR/PR README, PR explanation, or durable change-context documentation | `mr-readme-generation` | `adr-review` |
| Repeated review context setup | `review-context-generation` | `repository-orientation` for repo facts before drafting context |
| Durable documentation knowledge extraction, freshness review, conflict routing, or target selection | `documentation-knowledge-compiler` | Route reusable review or implementation knowledge to context generation, domain rules to `domain-rule-ledger`, architecture decisions to `architecture-decision-memory` or `adr-review`, and task progress to handoff/planning |
| Explicit or high-value multi-claim audit | `evidence-ledger` | `doubt-driven-development` when the claim itself needs falsification |
| Transfer in-progress work or resume in another session | `handoff-generation` | — |

For mixed requests, start with the intended output. A design discussion stays with `requirement-grill`, `grill-design` or `grill-with-docs`. Compare the same input before the decision. Delegate structural views, behavioral proposals or illustrated documents as above, and acceptance scenarios to `spec-driven-development`. An absent optional capability leaves the discussion, implementation and review routes available. Use ordinary explanation or a small table and inspect the original sources directly. A small change needs no extra workflow, document or model.

For an adopted executable-spec project, the entry above is **also a pre-design supplement**, not a request phrase the user must know. If an observed difference between plausible plans affects state ownership across consumers, public compatibility, or which population could ship, consult the selected `spec-driven-development` decision strategy *before* deciding the design or packaging dependent work. A vague business request still enters `requirement-grill`; a boundary-design request still enters its normal design route. These routes carry the distinguishing observation and ask the appropriate owner rather than waiting for a finished Spec. Explicit strategy exploration does not require prior adoption. Do not activate this path just because code has tests or the task is a routine local repair. If the capability is missing, report that limitation rather than inventing a handoff.

7. Apply bounded execution supplements after selecting the generic workflow.
   - Add `ui-ux-design` as a secondary execution supplement for user-facing screen design, layout of a static reading page, or interactive UI work (forms, navigation, focus, selection, feedback, recovery or language affecting a task). For a static page, inspect the reading order and presentation without inventing controls.
   - `ui-ux-design` is never the primary lifecycle route. It supplements the selected requirement, design, implementation, verification, or review workflow and must not replace `requirement-grill`, `grill-design`, `controlled-implementation`, `test-first-verification`, or final review gates.
   - Skip `ui-ux-design` for non-UI work, prose alone, interaction-neutral typos and output that is purely machine-consumed. Do not load it merely because a repository contains frontend code.
   - Use the selected UI capabilities by phase. Resolve or reuse design decisions in `ui-ux-design`, build with `ask-ui-build` and inspect the rendered result with `ask-ui-review`. When `ui-ux-design` is selected, follow its `references/ui-capability-contract.md`. Keep contract-only and review-only scope. Preserve existing contract revisions, project owners and independent review. Use the bundled UI and Japanese guidance by default. Consult personal skills only when requested or required by the project.
   - Independently, use selected `ask-japanese-writing` before drafting or reviewing reader-facing Japanese, even when the request is in another language. Include tiny labels, errors, localized values in structured output, messages, documentation, reports, explanations, rewriting and translation. For wording alone use the matching language references directly. Skip literal copies, code, machine-only data and brief factual answers. Do not route a Japanese request for an English artifact here just because of the request language.
   - Record the observed UI signal and the applicable pattern/verification subset; do not invent project users, branding, business priorities, or missing interaction states.

8. Apply project overlay skill selection.
   - If a project overlay contains framework, domain, UI/UX, architecture, CI, data, security, or other repository-specific skills, consider them after generic workflow selection and bounded ASK execution supplements.
   - Select overlay skills only when the overlay signal applies to the selected work type.
   - Do not copy project-specific users, branding, rules, or patterns into the generic routing table.
   - For stack-specific implementation overlays, follow `docs/stack-implementation-overlay-contract.md`. They may supplement `controlled-implementation` and `test-first-verification`, but must not replace the generic workflow.

9. Retain reasons for material omissions. Explain them when requested or when they limit the result.

10. Apply overlays before action.
   - Risk overlay: if any task involves destructive, external, production, auth, secret, dependency, migration, billing, email, or infra impact, run `risk-gate` before the selected workflow proceeds to action.
   - Evidence overlay: apply `ask.claim-evidence-status@1.0.0` inline for ordinary work. Select `evidence-ledger` only for `explicit_claim_audit`, `multiple_material_claims`, `high_stakes_readiness`, `cross_artifact_synthesis`, or `stable_claim_ids`.

11. Preserve review gate minimality.
   - For each evaluative review, `review-router` requires one signal-independent `review-ai-quality` baseline first. Trace each additional gate to an exact mapped signal and evidence. Only an explicit final decision request adds `review-final-merge-gate` last.
   - Missing changed-file, diff, context, output, or verification evidence must be reported as `insufficient_evidence`, not as a skipped gate.
   - Required gates not present in executed gate evidence must be reported as under-processing.
   - Heavy gates selected without trigger signals must be reported as over-processing warnings.
   - Do not select every review gate by default.

12. Proceed with each independent authorized outcome whose prerequisites pass. Hold dependent steps until required evidence, capability and approval are present.

13. Preserve lifecycle responsibility boundaries.
   - Use `docs/lifecycle-artifact-contract.md` as the canonical Requirement -> Spec -> Work Package -> Verification -> Implementation boundary.
   - Downstream artifacts reference upstream IDs and emit only owned fields or explicit deltas.
   - Missing upstream artifacts do not force synthetic reconstruction; use the compact path for localized work.
   - Stop on contradictory upstream values or Requirement-owned changes without authoritative decision evidence.

## Output

Lead with results, decisions, important checks, unknowns and stops. On request, trace alternatives and the specification to code and tests. For route diagnostics, use recorded selections, reasons, gates, skips and execution evidence. Mark unobserved use unknown. Keep the Routing Decision below internal unless requested or required by contract.

Emit or update one shared `Execution Envelope` following `docs/execution-envelope-contract.md`. Preserve managed sidecar and required inline boundaries without duplicate route sections.

Execution Envelope:
```json
{
  "schema_version": "1.0.0",
  "route": { "work_mode": "実装", "operating_mode": "delivery_quality", "user_facing": "...", "internal": { "primary": "controlled-implementation" } },
  "evidence_status": { "checked": [], "missing": [] },
  "stop_reason": { "status": "none", "details": [], "human_decision_required": [], "stop_if": [] },
  "next_action": "..."
}
```

Routing Decision:
- Decisive signals:
- Reason for primary route:
- Reason for each secondary route:
- Applicable execution supplements:
- Intentionally skipped:
- Risk overlay:
- Uncertainty:

## Exit criteria

- One primary workflow is selected.
- Any secondary workflow has a clear reason.
- Trivial work is not over-processed.
- Critical risk is routed to `risk-gate` before action.

## Optional Metrics Event Candidate

Only when adoption metrics are explicitly enabled or requested, and the routed delivery task reaches a meaningful durable state, include a `Metrics event candidate` following `docs/metrics-event-contract.md`.

Do not emit metrics for a bare router invocation, a partial conversation, a trivial edit with no adoption measurement need, or hidden telemetry.

## Failure modes

| Failure | Correction |
|---|---|
| Running all skills | Use smallest sufficient workflow. |
| Skipping process for high-risk work | Reclassify by impact, not diff size. |
| Asking broad questions before routing | Route first; ask only blocking questions. |
