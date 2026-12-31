---
name: requirement-grill
description: Turn vague business intent into a Requirement Contract while preserving human decision boundaries and evidence status.
---

# Requirement Grill

## Goal

Identify the outcome behind a request before design or implementation. Skip reframing when the problem and outcome are settled.

This is decision support. It may recommend a decision, but unresolved value, priority, workflow, or business-rule decisions remain human decisions.

## Use when

- An executable work package depends on an unresolved business choice. Ask who may approve, for example, only if the two answers permit different outcomes. Pass confirmed parts to `work-package-compiler` and hold just the dependent action.
- The business meaning, success condition, user intent, affected workflow, or domain rule impact is unclear.
- The next step might be `work-package-compiler`, `grill-design`, or `spec-driven-development`, but the decision boundary is not stable.
- A request could reduce manual steps but might shift responsibility, approval, or correction burden.
- `docs/ai/domain-rule-ledger.md` exists and should constrain or question requirement definition.

## Do not use when

- The requirement is already confirmed and ready for implementation planning.
- The user asks for technical design stress testing only. Use `grill-design`.
- The user asks for implementation planning from a stable requirement. Use `spec-driven-development`.

## Process

For a consultation, state in one sentence what will finish it. Infer whether the user needs a policy, an observable specification, a design choice or implementation preparation. Do not ask them to pick a mode. At each layer distinguish decisions needed now, settled decisions, facts to investigate, provisional choices within delegation, and deferred work. Ask once per common rule, isolate exceptions and respect local prohibitions, impact and reversibility. Use the [question handbook](references/question-handbook.md) for examples.

Check the source, decision authority, scope, revision and review trigger separately from the five claim statuses in `docs/claim-evidence-status-contract.md`. Verify the utterance separately from its content. Distinguish recall, AI inference, assent and an explicit choice on an example under applicable delegation. Trace derivative tests, notes and summaries back to the shared proposal. Neither seniority nor repetition establishes authority or understanding.

Before each follow-up, identify what is being decided and by whom. If settled, return a confirming example and stop. Hold adoption while authority or applicability is unconfirmed. Assent alone needs no follow-up question. Ask only when the owner can make a consequential choice now. Put alternative results first, then the recommendation, largest downside and who decides. For conflicting requests show the condition for feasibility and an alternative. After about two exchanges without progress, change evidence, example or respondent, or defer. Never turn silence into consent.

Keep the decision, its status and its owner consistent across prose, structured fields and handoff. Check each added condition against this case's adopted source. Examples describe possibilities. Restoring a partial value alone says nothing about retention time. Leave immaterial unknowns open without asking. A request for options ends with the comparison. Only the authorized person can choose, defer, decline or accept risk.

With approved project history and `traceability-visualization` selected, use its `references/work.md` to resume existing topics. During writable development, persist a material unresolved question before waiting, and record an authorized answer against the same ID. Leave read-only consultations unchanged.

A confirmed violation stops the affected action. Independent checks may continue. Investigate factual requests. Keep the assignee of permitted work separate from the decision owner. Carry necessary open items in the existing ticket or handoff with their reference, owner (or owner search), resume trigger, due date or checkpoint and blocked scope. Preserve implementation approval and verification independently.

For an ASK-managed request or requirement, check the underlying responsibility before assigning a semantic ID under `docs/lifecycle-artifact-contract.md`. Keep the request and its accepted requirement distinct, even when they share a subject.

When a design change raises a business question, compare the affected outcome with the original promise. Use the evidence already collected by review or design. If necessary and selected, use `traceability-visualization` to check the source. Otherwise read it directly. Return only the unresolved outcome to its decision owner, leaving technical choices with the design route.

1. Read `docs/lifecycle-artifact-contract.md` and gather the smallest useful evidence. When a later completion, merge, or release claim needs item-level mapping, also use `docs/lifecycle-traceability-contract.md` and assign stable IDs only to the decisions that claim will consume.
   - Current user request, issue, approved spec, or discussion.
   - Existing docs, ADRs, tests, or repo behavior when relevant.
   - `docs/ai/domain-rule-ledger.md` when present.

2. Separate evidence lanes.
   - User decisions or stated intent.
   - Verified repo facts.
   - Domain rules with canonical evidence status and separately recorded human authority.
   - Supported or hypothesis domain rules.
   - AI hypotheses.

3. Use domain rules safely.
   - `Verified` rules may be constraints when scope matches; human authority identifies the decision owner but does not replace evidence status.
   - `Supported` rules produce caution and follow-up checks.
   - `Hypothesis` rules produce questions only.
   - Rules with `Record state=contradicted` or stale evidence require human/domain-owner decision before use as constraints.

4. When the requested mechanism could solve different problems, separate it from the actor’s goal. Contrast plausible explanations by the observation that would distinguish each, including an overlooked constraint and an alternative that avoids the proposed mechanism. Check original traces or a small experiment before asking. When outside expertise could change the choice, cite the relevant primary study, domain practice or analogous system, say what transfers and where it breaks, and label the inference.
   - Example: “cache prices” could mean repeated catalog calls (trace duplicate keys within one quote) or slow rendering (the catalog is already done while the view stalls). Batching may solve the first without storing prices. Only the owner can decide whether a stale quote is acceptable.
   - Ask only the next material question when blocked.
   - Do not ask broad question dumps.
   - Do not ask for facts that the repo or docs can answer.
   - If progress is possible, state the reversible assumption and keep it out of durable contracts.
   - Connect the user, purpose, external responsibilities and decision owner to the existing Requirement and relevant system context (C1) if available. For complex alternatives, show the same actor, initial state and input side by side before the question. Explain which outcomes and side effects change, what remains unknown, and the recommendation and tradeoff.
   - If helpful and selected, use the `spec-driven-development` candidate preview for promises, `architecture-modeling` for responsibility, `code-visualization` for a `design-preview` or `engineering-documentation-generation`’s `references/diagram-selection.md` for a decision table. Otherwise compare in plain language. Keep unapproved and unexecuted options explicit. Revise only affected cases after corrections, then return the actual decision to its owner.

When an adopted project has competing promises that would assign a different owner, compatibility promise or rollout scope, or the user explicitly requests a strategy, present one situation in which plausible promises yield different results for the affected user. The business owner decides which result is acceptable; a passing prototype is not an approval. Preserve the rejected alternative or unresolved branch in the existing decision context. If the selected `spec-driven-development` capability is available, its `references/decision-led-test-strategy.md` connects that decision to design and delivery.

5. Record only the business decision in the Requirement Contract below. Do not add behavior, task, verification, or implementation fields. If a prior Requirement Contract exists, reference it and emit only an explicit delta; a Requirement-owned delta requires authoritative business decision evidence.

6. Route next.
   - Use `work-package-compiler` only when required business decisions are resolved.
   - Use `grill-design` when technical decision trees or tradeoffs remain.
   - Use `spec-driven-development` when behavior is clear enough for implementation planning.
   - Use `reject / needs human decision` when the value, owner, policy, or rule choice is still unresolved.
   - Express the next action in work terms for the user; keep skill names in the route/debug fields.

## Output

Use the shared `Execution Envelope` from `docs/execution-envelope-contract.md` for route, evidence, stop reason, and next action. This skill emits the Requirement Contract and decision boundary below; it does not repeat the envelope fields.

```text
Requirement Contract:
- Artifact ID:
- Artifact type: requirement
- Why the change is needed:
- Business actor:
- Business object:
- Desired outcome:
- Responsibility boundary:
- Policy boundary:
- Success condition:
- Failure condition:

Conditional fields, omit when irrelevant:
- Upstream refs:
- Trace decision IDs:
- Unresolved human decisions:
- Domain-rule constraints:
- Non-goals:
- Evidence status:

Deltas, only when changing a referenced Requirement:
- Target ref / field / previous / new / reason / decision evidence:

Decision boundary:
- AI-supported:
- Human decision required:
- Do not compile yet:
```

## Exit criteria

- User decisions, repo facts, domain rules, and AI hypotheses are separated.
- Unresolved business decisions are not converted into implementation scope.
- The next route is explicit and justified by evidence.
- The output is compact enough to feed `work-package-compiler` or another focused skill.
- Unchanged upstream values are referenced, not copied.

## Failure modes

| Failure | Correction |
|---|---|
| Acting as a verification gate | Route verification to review skills. |
| Compiling unresolved assumptions into tasks | Mark `needs human decision`. |
| Asking every possible question | Ask the next material question only. |
| Promoting new rule candidates | Send candidates to `review-to-rule-compiler` or `domain-rule-ledger` with gates. |
