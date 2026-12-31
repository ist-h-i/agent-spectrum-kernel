---
name: adr-review
description: Decide whether an architectural decision should be recorded, updated, or superseded. Use for hard-to-reverse choices involving APIs, persistence, architecture boundaries, dependencies, deployment, security, or cross-team contracts.
---

# ADR Review

## Goal

Keep architectural memory durable without turning every small choice into documentation.

## Use when

A decision:
- is hard to reverse,
- affects multiple modules or teams,
- changes a public API or data contract,
- introduces or removes a dependency,
- changes persistence, deployment, security, or reliability posture,
- resolves a disputed design direction,
- invalidates or supersedes an older ADR.

## Do not use when

- The decision is a local implementation detail.
- Existing docs already capture the rationale accurately.

## Process

When revisiting a decision, check which upstream property and other contracts survive. Retain the old rationale, alternatives and conditions that would reopen the choice. Use `traceability-visualization` only if selected and useful. Otherwise inspect the relevant sources directly.

For a settled topic, cite its ID, adopted revision, evidence and delegated scope. Compare the existing ADR with the proposed choice, effective date, exceptions, counterexample and affected checks. Keep a sufficient ADR with a reason. Preserve rejected alternatives and history. Route changed business promises and observable outcomes to their Requirement and Spec. Before writing, verify adoption, separate permission to edit and the current source revision. Hold only the overlapping conflict.

1. Read existing ADRs, architecture docs, and `docs/ai/architecture-decision-memory.md` when it exists. Treat architecture memory as pre-ADR or supporting context; ADRs remain canonical when present.

2. Identify the decision.

```text
Decision:
Alternatives:
Constraints:
Consequences if wrong:
Reversibility:
```

3. Check consistency with previous decisions.
   - Where a model exists, trace affected element IDs to accepted rationale and actual implementation. Distinguish outdated views, code drift and a genuinely superseded choice. Propose a correction at the responsible source. A diagram alone cannot supersede an ADR.

4. Check whether architecture memory should be added, refreshed, contradicted, or promoted into ADR work.

5. Decide:
- no ADR needed,
- new ADR,
- update existing ADR,
- supersede existing ADR.

6. Draft the smallest adequate ADR.

When tests depend on the decision, identify the constraints they actually check. Keep scope, decision date, applicability and explicit replacement here. Reuse the project's stable identifiers. If the project uses `traceability-visualization`, give the ADR a revision for versioned references and inspect the affected checks before replacing it. Preserve earlier decisions and any limits on acceptance.

## ADR template

Choose a stable responsibility for the heading. Use the `adr` kind from `docs/lifecycle-artifact-contract.md`, for example `order__price-calculation--adr-placement`. Search decisions in the current namespace before creating one.

```text
# order__price-calculation--adr-placement: Calculate order prices in the API

Date:
Status: proposed | accepted | superseded | deprecated

## Context

## Decision

## Options considered

### Option A
Pros:
Cons:

### Option B
Pros:
Cons:

## Consequences

## Verification / review trigger

## Supersedes / superseded by
```

## Output

```text
ADR decision:
- Needed: yes | no | update | supersede
- Reason:
- Existing ADRs affected:
- Architecture memory affected:
- Proposed title:
- Key consequences:
- Review trigger:
```

## Exit criteria

- The decision’s reversibility and cross-cutting impact are assessed.
- ADR status is clear.
- Rationale is recorded without excessive ceremony.

## Failure modes

| Failure | Correction |
|---|---|
| “The code documents it.” | Code documents what, not why. |
| ADR for every small choice | Record only durable architectural decisions. |
| New ADR ignoring old ADRs | Read and link/supersede existing decisions. |
