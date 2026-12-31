---
name: review-router
description: Route an evaluative PR, diff, commit, patch, design artifact, or generated-code review through one mandatory baseline semantic review, exact-signal additional gates, and an optional final merge decision.
---

# Review Router

## Goal

Require one ordinary semantic review result for every evaluative review request, add only evidence-triggered specialized gates, and leave final merge authority to the final gate.

## Use when

- Reviewing a proposed plan or experiment, PR, diff, commit, patch, design artifact, or generated code.
- A review request may need logic, design, compatibility, evidence, domain, architecture, output, adversarial, code-health, risk, ADR, release, or final-decision judgment.

## Do not use when

- The user asks only for a non-evaluative summary.

A missing concrete target is not a reason to skip this router. Record one baseline result as insufficient evidence and name the target evidence needed.

## Canonical policy

Read schemas/review-signal-gate-map.json. It owns:

- the signal-independent baseline gate;
- exact signal-selected additional gates;
- the heavy-gate over-processing subset;
- the requested-only final gate; and
- the closed impact-ordered finding fields.

Do not create another signal map in prose or in an adapter.

## Process

If a proposed change conflicts with a decision or check, trace both revisions, including removed links. Verify the actual behavior and neighboring counterexample before attributing a finding to code, spec or test. Keep all required review gates. If `traceability-visualization` is selected and useful, its `--context` query with operation `review` can locate consumers and their constraints on each revision. Otherwise inspect the relevant sources directly. Always verify missing links and conflicts in the diff and primary sources.

1. Classify the request and target.
   - A specialist-only evaluation still gets one baseline within the requested scope and the applicable specialized checks. Report any material out-of-scope discovery separately. Limited coverage cannot support whole-PR approval. A purely descriptive summary needs no review.
   - If the request is evaluative, require exactly one logical review-ai-quality baseline result.
   - Exactly one means one current gate result in route/evidence. Do not claim a physical invocation count without runtime evidence.
   - If the target is absent, the baseline result is insufficient evidence.

2. Inspect the smallest applicable evidence set.
   - For a plan, use the proposal (including one in the conversation), intended outcome and current constraints. Review what the work would change. Future execution results are required only for claims that depend on them. Planning alone does not request a review or add a gate.
   - target and changed files;
   - diff or changed artifact;
   - affected contracts and compatibility surface;
   - relevant tests and automated evidence;
   - affected output;
   - repository context, docs, ADRs, and active ledgers;
   - CI evidence when the requested judgment depends on it.
   Missing applicable evidence stays insufficient evidence. Evidence that is not applicable to the concrete target is not required.

3. Extract exact observed signals.
   - Use only IDs in signal_to_gates. Merge newly evidenced signals with prior observations and recompute additional gates without repeating the baseline. Unknown coverage differs from checked with no signals.
   - Evidence explains a signal but never acts as a trigger ID.
   - Unknown, free-form, negated, or inferred-from-layer signals do not select a gate.
   - An explicit code-health audit of the target (including technical debt or instruction simplification) supplies `code_health_review_requested` even if no issue is found. Cite the request and scope. Never invent a defect signal to justify the audit.
   - Preserve business invariants as review context. Require `review-domain-impact` for a mapped signal such as `business_rule_change`, not merely for touching code that implements an unchanged rule. If preservation cannot be established, mark the affected judgment `insufficient_evidence`.
   - automated_evidence_required selects review-automated-gate when a judgment depends on automated test/build/lint/typecheck/static-analysis/CI evidence.

4. Run the baseline semantic review first.
   - review-ai-quality covers logic, local design, state/error boundaries, types/contracts, compatibility, observability, concurrency, performance signals, test adequacy, maintainability, and scope.
   - Specialized signals discovered by baseline are routed; baseline does not decide domain, architecture, output, adversarial, risk, ADR, release, approval, or final merge questions.
   - Check availability before baseline, additional and final gates. A missing baseline capability stops as capability_missing. Heavy gates never substitute for it.

5. Select additional gates.
   - Map exact observed signals through signal_to_gates.
   - Deduplicate gates and order them by signal_selected_gates.
   - Run no heavy gate merely because it exists or because the change is important.
   - Apply the active adapter capability gate against selected_skills. Missing required capability remains explicit and blocks any dependent final judgment.
   - On capability_missing, name the missing gate and a verified profile or closed override. Explain which judgment must wait and how to check a proposed change before approval. Never simulate it. Continue independent authorized work. A declined optional suggestion cannot suppress a required gate.

6. Compile one finding inventory.
   - Follow ask.review-finding@1.0.0 in docs/review-finding-contract.md.
   - Preserve unique Finding IDs across gates.
   - Order merge blockers first, then blocker/major/minor/nit, then Finding ID in code-unit order.
   - Category is metadata. Do not emit empty category sections.

   - If this project enabled `.agent-spectrum-kernel/findings/config.json`, capture meaningful findings using the project-root `docs/finding-intake.md` linked from `AGENTS.md`. Reuse source/Finding IDs on retries, retain evidence status, and keep current review blockers in this review. Saving a finding does not confirm it or authorize a durable rule.

7. Run review-final-merge-gate only when a final decision is explicitly requested.
   - It runs after baseline and every required additional gate.
   - Missing required gate evidence remains insufficient evidence.
   - The router never approves.

8. Detect deviations.
   - Under-processing: the one baseline result or another required gate result is absent.
   - Over-processing: an executed signal-selected gate has no mapped observed signal.
   - Baseline is never over-processing because it is signal-independent.
   - Final-gate overactivation: final gate ran without a final-decision request.
   - Missing-evidence deviation: an unavailable applicable input was skipped, omitted, or treated as pass.

## Output

Use the shared Execution Envelope from docs/execution-envelope-contract.md for route/evidence/stop/next-action control. Ordinary user-facing review output contains only:

~~~text
Baseline review:
- Gate: review-ai-quality
- Status: pass | pass_with_comments | fail | insufficient_evidence
- Evidence: target and applicable evidence checked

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
  Category: optional metadata

Suggestions:
- concise evidence-grounded supplementary guidance, when useful

Decision:
- approve | approve with comments | request changes | block | insufficient evidence
~~~

Use specialist notes as inputs. Report each additional gate once in the line format above. Preserve reasons, findings references and residual risk in evidence. Use `pass_with_comments` for non-blocking observations only. Keep failures and missing evidence explicit. Do not append internal gate templates to the report.

Omit Suggestions unless concise guidance grounded in work already reviewed adds decision-relevant value beyond the findings and verification stated. State relevant evidence limits and conditions; do not repeat findings or checks, invent defects, imply unperformed gates or CI passed, or turn missing evidence into approval. Guidance may be useful even when no material defect is found or evidence is missing. It is separate from a formal final merge judgment and does not grant permission for consequential action.

For each material evidence gap, briefly retain the related behavior already verified and its source in the existing evidence summary. Distinguish the verified layer from the unverified layer; a passing test count alone is not that conclusion. Do not repeat it under Suggestions.

Omit Decision when no final decision was requested. Missing evidence is a closed canonical JSON-line inventory: emit exactly one record with exactly the four named string fields for every `insufficient_evidence` gate in gate order. Reject unknown or duplicate gate IDs, records for non-insufficient gates, partial coverage, missing or extra fields, and `- none` mixed with records. Use `- none` only when no gate is insufficient. Use `- none` for empty Additional required gates or Findings. Do not emit Skipped heavy gates or empty category sections in ordinary output.

For explicit validation/debug requests only, append Diagnostic applicability with complete gate states, skip reasons, missing inputs, trigger signals, under-processing, over-processing, and final-gate overactivation.

## Routing Decision

- Decisive target/evidence:
- Baseline result:
- Additional exact-signal routes:
- Final decision requested:
- Capability or evidence gaps:
- Uncertainty:

## Exit criteria

- Every evaluative request has exactly one logical baseline result or explicit baseline insufficient evidence.
- Baseline is signal-independent and excluded from heavy/over-processing classification.
- Every additional gate traces to an exact controlled signal.
- No all-heavy default exists.
- Missing applicable evidence is insufficient, never skipped or pass.
- Findings follow the one closed impact-ordered inventory.
- Ordinary output omits skipped-layer and empty-category boilerplate.
- Final decisions are optional, last, and owned only by review-final-merge-gate.

## Failure modes

| Failure | Correction |
|---|---|
| Optional ordinary semantic review | Require exactly one review-ai-quality baseline result. |
| Heavy gate substitutes for baseline | Stop for missing baseline capability or evidence. |
| Free-form evidence selects a gate | Require an exact signal_to_gates ID. |
| Every gate runs by default | Keep only baseline plus mapped additional gates. |
| Missing target exits silently | Emit baseline insufficient evidence and the next required input. |
| Category report hides impact | Compile one blocker/severity-ordered inventory. |
| Router approves | Run review-final-merge-gate only when a decision was requested. |
