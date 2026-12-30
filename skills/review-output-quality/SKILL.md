---
name: review-output-quality
description: Review human-facing, system-facing, AI-facing, and generated outputs for consumer fit, visual finish, usability, structure, accessibility, and contract compliance. Use when review-router detects changed UI, reports, docs, CLI/API output, or generated content.
---

# Output Quality Review

## Goal

Review changed output as a product of its intended consumer, medium, and decision context, without inventing persona, brand, or output goals that are not evidenced.

## Use when

- A diff, PR, generated artifact, or design change affects human-facing output such as UI, reports, docs, notifications, CLI output, or generated prose.
- A change affects system-facing or AI-facing output such as API responses, structured files, prompts, model outputs, logs, schemas, or machine-consumed fields.
- `review-router` marks the Output quality layer as required or insufficient evidence.
- `review-ai-quality` routes output-layer signals here.

## Do not use when

- The output cannot be observed through a screenshot, rendered artifact, sample response, CLI output, generated text, schema, or contract.
- The question is internal implementation quality. Use `review-ai-quality`.
- The issue is domain meaning rather than output fitness. Use `review-domain-impact`.
- The issue is adversarial misuse or high-impact failure path. Use `review-adversarial-risk`.

## Required context

Read available project review context before judging consumer fit:

- `docs/ai/review-context.md`,
- project overlay rules such as `AGENTS.project.md`,
- relevant docs, examples, screenshots, schemas, output contracts, style guides, or product requirements.

If `docs/ai/review-context.md` has `context_status: template`, treat it as missing context. If it has `context_status: stale`, refresh affected claims or mark those judgments as `insufficient_evidence`.

If target audience, purpose, medium, or output contract is missing, mark the affected judgment as `insufficient_evidence` instead of giving generic UX, copy, or formatting advice.

Limit that gap to judgments which depend on the missing fact. A public page or supplied screenshot can support a scoped visual critique without a private contract or invented persona. Existing contracts do not exclude observable design weaknesses beyond their acceptance criteria. Review-only requests authorize findings, not silent edits.

Check the active adapter's `selected_skills` first. For a UI target, use the selected `ask-ui-review` rendered procedure, the applicable parts of selected `ui-ux-design` and the current task's `UX supplement` when one exists. Absence of that record limits only judgments that depend on unstated interaction semantics. Never invent a persona, product goal, or generic redesign. An unavailable optional aid does not remove the checks below.

For Japanese that people read, use selected `ask-japanese-writing` with the actual medium, intended reader, source and state, including label-only changes and localized fields in structured data. Compare the reader's likely interpretation with the evidence. Separate false outcomes, lost conditions or unsafe advice from comprehension problems and optional preferences. Check that a shorter version preserves the affected target, timing, uncertainty and recovery. A lint result cannot establish meaning, tone or task success.

## Process

1. Identify the output target.
   - medium: UI, report, docs, CLI, API, file, generated text, AI output, log, notification, or other,
   - consumer: human, system, AI, or mixed,
   - purpose: decision support, task completion, recovery, integration, audit, communication, or other,
   - observed artifact or contract.

2. For a static page layout or interactive UI, bind findings to applicable patterns and evidence. On a reading page, check the opening, sequence, type and reflow. Require interaction evidence only for behavior that exists or is required.
   - Confirm the observed UI signal that made `ui-ux-design` applicable.
   - Consume the adopted design contract revision or scoped decision and, when selected, the applicable obligation trace from `skills/ui-ux-design/references/ui-capability-contract.md`. For nontrivial delivery, require a separate reviewer using raw task/artifacts without implementation conversation or expected verdict; report unavailable independence. Contract/source checks alone leave affected runtime judgments `insufficient_evidence`. Keep ASK gate statuses and authority; external review verdicts are supporting evidence, not a gate substitute.
   - Inspect the actual image at whole-screen, representative-component and task/state levels: scan order, density, text hierarchy/wrapping, alignment, spacing and action emphasis. Include relevant narrow views and select/table probes from the connection reference. Non-collision and equal CSS values do not prove optical spacing; label clearance does not measure icon-to-border inset.
   - Trace each UX finding to the applicable principle/pattern, observed artifact/state, concrete relationship, reading/interaction impact and repair direction. Identify design gaps beyond a contract separately from violations; exact dimensions or implementation causes remain unknown unless evidenced.
   - Use screenshots/rendered artifacts for static hierarchy, typography, spacing, labeling and visible state only. Judge visual finish, task usability and functionality separately; passing functional checks or numeric scores cannot approve the other dimensions.
   - Require interactive or state evidence for focus/selection transitions, loading, duplicate-action prevention, actual undo, pre-commit cancellation, input retention, scoped retry, recovery, and whole-screen blocking.
   - For partial data, distinguish legitimate empty, missing, stale, partial, and complete. Do not accept zero-filled or derived output when prerequisite truth is incomplete unless the product contract explicitly defines that semantics.

3. Check human-facing output when applicable.
   - visibility and information hierarchy,
   - typography, wrapping, alignment and content/icon/border relationships,
   - cognitive load and information density,
   - evidenced user/audience fit without invented personas,
   - natural task language and unambiguous action/result wording in the rendered position and current state, including Japanese labels/feedback when applicable,
   - accessibility and equivalent interaction constraints,
   - current/focus/selected/loading/error/success/completed state when applicable,
   - actionability, continuation, reversibility, and recovery,
   - preservation of healthy regions and user input across independent failure.

4. Check system or AI-facing output when applicable.
   - structure,
   - completeness,
   - consistency,
   - parseability,
   - output contract fit,
   - machine-consumable fields,
   - missing or ambiguous information.

5. Control review noise.
   - Distinguish observed roughness from taste: explain the concrete relationship and its effect, not merely “unpolished.” A style guide or explicit contract violation is not required to report a visible finish defect.
   - Do not invent brand, persona, or project goals.
   - Do not report internal implementation concerns here.
   - Do not block on an optional aesthetic alternative. Supported visual findings can still need correction even when clicks work; assign severity/blocking from evidenced impact and the requested quality scope.
   - Visual taste alone is not a Major or Blocker; require an evidenced task, contract, inclusion, state, recovery, or consequence failure.
   - Do not impose a finding quota or automatically reject a dense comparison list, a large introduction heading or cards. Keep appropriate design choices and avoid unrelated redesign.

6. Return output quality gate status, not final merge approval.

## Output

Use the `review-router` report format. Summarize these working notes in one Additional required gates entry with the exact signal IDs. Report missing inputs under Missing evidence.

Actionable output findings follow `ask.review-finding@1.0.0` in `docs/review-finding-contract.md` and join the one impact-ordered review inventory.

```text
Output quality gate:
- Gate status: pass | pass_with_comments | fail | insufficient_evidence
- Evidence: checked target, supporting facts and any residual risk
- Actionable findings: shared fields, optional category `output`
- Output target:
- Consumer: human | system | AI | mixed
- Output purpose:
- Review scope:
- Required context:
- Missing context:

Human-output checks:
- visibility:
- information hierarchy:
- visual finish / typography / spacing:
- cognitive load:
- persona fit:
- language / action semantics:
- interaction states / feedback:
- accessibility / equivalent paths:
- actionability / continuation:
- reversibility / consequence:
- partial failure / recovery:

Interactive UI evidence:
- applicable harness patterns:
- rendered/static evidence:
- exercised state transitions:
- retained or restored state:
- retry / recovery result:
- missing interactive evidence:

System/AI-output checks:
- structure:
- completeness:
- consistency:
- parseability:
- contract fit:
- machine-consumable fields:

Residual output risk:
- ...
```

## Exit criteria

- Output-layer findings are separated from implementation, domain, and adversarial findings.
- Human-facing and system/AI-facing output checks are represented when applicable.
- Dynamic UI claims are not accepted from screenshot-only evidence.
- For rendered UI judgments, visual finish is observed separately from functional success and supported finish defects are distinguished from optional alternatives. Contract/schema-only review assesses applicable criteria without claiming actual rendering was inspected.
- Applicable UI findings trace to a principle/pattern plus an observed reading/task/state/recovery consequence.
- Missing persona, medium, sample output, output contract, or required interactive evidence produces `insufficient_evidence` only for the affected judgment.
- Every actionable finding uses the closed common fields and names the consumer impact and observed failure trace.
- Final merge decision is left to `review-final-merge-gate`.

## Failure modes

| Failure | Correction |
|---|---|
| Inventing persona or brand goals | Mark dependent judgments as missing while retaining supported task-based and visual findings. |
| Equating contract/test success with visual finish | Inspect whole-screen hierarchy and component relationships in the actual rendering. |
| Reviewing internal code design | Route to `review-ai-quality` or `review-architecture-impact`. |
| Treating preference as defect | Require consumer impact, contract, inclusion, state, recovery, or consequence evidence; do not promote taste to Major/Blocker. |
| Proving dynamic UI behavior with a screenshot | Exercise the transition and inspect the resulting visible and underlying state. |
| Judging unobserved output | Request screenshot, sample response, rendered text, generated artifact, contract, or interactive evidence appropriate to the claim. |
| Approving the PR directly | Report gate status only. |
