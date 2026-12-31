---
name: grill-with-docs
description: Stress-test a plan against existing repository language, docs, CONTEXT files, ADRs, schemas, and domain models. Use when a design must fit an established system.
---

# Grill With Docs

## Goal

Prevent the agent and user from inventing a parallel design language that conflicts with the existing system.

## Use when

- The task touches domain terms, workflows, persistence, APIs, architecture, or states.
- Existing docs, ADRs, schemas, or context files exist.
- A plan introduces new concepts, modules, events, states, or names.
- The user asks whether a plan fits the current system.

## Do not use when

- The change is local and does not touch domain or architecture language.

## Process

Keep the requested stopping point explicit. Read adopted sources for scope, revision, effective dates, exceptions, decision authority and review conditions before asking. Treat recollections as leads and trace AI-derived notes and tests to their common origin. Check the five evidence statuses separately from authority. Investigate factual gaps. Ask the decision owner only when current records cannot resolve an outcome that matters now. Show the contrasting results first, then the recommendation and greatest downside. For incompatible constraints state what would have to change and give a feasible alternative.

After each reply, stop with an example if the requested choice is settled. Hold adoption pending evidence of authority or scope. Silence or assent alone warrants neither adoption nor a new question. After about two stalled exchanges, change the evidence, example or respondent, or defer with the affected scope, next check, owner and trigger in the existing handoff. Preserve approval and proof.

In prose, structured fields and handoff, retain the decision's status and authorized owner when someone else investigates, records or drafts the specification. Name that work and its assignee separately. Stop work that violates an applicable constraint even if independent checks continue. Use `requirement-grill`'s `references/question-handbook.md` when selected.

For a contested design constraint, trace the original requirement and current decision. Separate the desired outcome from the chosen method. If `traceability-visualization` is selected and useful, its `--context` query with operation `design` can trace a specific responsibility upstream to the governing decision. Otherwise inspect the relevant sources directly. Verify scope, exceptions and authority in the original.

1. Inspect written context.
   - README
   - docs/
   - architecture docs
   - ADRs
   - CONTEXT.md or context maps
   - API docs
   - schemas and domain model files

2. Build a small glossary.

```text
Canonical terms:
Overloaded terms:
User terms that differ from repo terms:
Missing concepts:
Stale or conflicting docs:
```

3. Challenge the plan.
   - Where does it align with existing language?
   - Where does it conflict?
   - What concept already exists under another name?
   - What new concept truly needs a name?
   - Which docs or ADRs constrain the decision?
   - Which docs would need to change if this plan is accepted?

4. Check disputed terms against the relevant model elements, Spec revision, ADR and actual code. When the difference is hard to read, compare current and proposed ownership, steps, state and outcomes for the same input. Choose only selected capabilities. Use `architecture-modeling` for structure, `spec-driven-development` for expected behavior, `code-visualization` for a sourced path or `design-preview`, and `engineering-documentation-generation`’s `references/diagram-selection.md` for contracts or transitions. Plain text or a table suffices if unavailable.

   Keep unapproved alternatives and unobserved outcomes explicit. Present the comparison, recommendation, tradeoff and one question together only when user judgment is required. Redraw affected differences after a correction.

5. Recommend the smallest doc action.
   - no doc change,
   - update existing doc,
   - add short CONTEXT note,
   - add/update/supersede ADR.

Return the decision to the existing Requirement, Spec or ADR owner. For authorized guide updates, hand the changed sections and decision references to `engineering-documentation-generation` if selected. Do not create documentation just to look thorough.

## Output

```text
Doc-grounded design review:
- Relevant docs/ADRs/schemas:
- Canonical terms:
- Conflicts:
- Proposed terminology:
- Constraints from existing decisions:
- Decisions needed:
- Recommended answer:
- Documentation updates needed:
```

## Exit criteria

- The plan is either aligned with existing language or conflicts are explicit.
- New terms are justified.
- Stale docs are reported instead of ignored.
- ADR/doc updates are scoped.

## Failure modes

| Failure | Correction |
|---|---|
| Inventing clearer terminology | Existing language wins unless it is proven wrong. |
| Ignoring stale docs | Treat stale docs as a finding. |
| Writing docs before the decision is stable | Decide first, document second. |
