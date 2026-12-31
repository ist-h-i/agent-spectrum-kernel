---
name: review-architecture-impact
description: Review structural and boundary impact in a diff, PR, commit, patch, or generated code. Use when review-router detects possible dependency direction, module boundary, layer, public contract, persistence, infrastructure, ownership, lifecycle, coupling, abstraction, or hard-to-reverse architecture impact. Reuse application-boundary-architecture for detailed boundary mechanics and adr-review for durable architecture records.
---

# Architecture Impact Review

## Goal

Find architecture issues that should not be hidden inside local implementation-quality review, while keeping ADR need and boundary-mechanics decisions separate.

This gate reviews structural impact in a review target. It does not replace `application-boundary-architecture`; use that skill when a finding requires detailed boundary mechanics such as ownership, dependency direction, external I/O, DTO/error trust boundaries, async lifetime, feature public API, usecase/repository/port/adapter/mapper necessity, ID boundaries, or architecture guard rollout.

It also does not replace `adr-review`; use `adr-review` when the architecture finding implies a durable decision should be recorded, updated, or superseded.

## Use when

A review target affects or may affect:

- dependency direction,
- module or feature boundaries,
- layer violations,
- public API or data contract stability,
- persistence boundaries,
- infrastructure leakage,
- abstraction level,
- lifecycle or ownership boundaries,
- cross-module coupling,
- hard-to-reverse structural change,
- application boundary mechanics covered by `application-boundary-architecture`.

## Do not use when

- The change is purely mechanical formatting, generated output, or copy.
- The architecture layer was evidence-backed skipped by `review-router`.
- The only issue is local readability or implementation quality; use `review-ai-quality`.
- The only unresolved question is whether to record an ADR; use `adr-review`.
- The task is implementation design before code exists; use `application-boundary-architecture` directly when boundary mechanics are unresolved.

## Review stance

Review architecture impact from repository evidence, not preference. A finding needs a file/line or artifact reference, the affected boundary, impact, and required fix. Avoid prescribing new layers unless the change creates a real boundary, ownership, dependency, lifecycle, or contract problem.

## Severity

| Severity | Meaning |
|---|---|
| `blocker` | Must fix before merge; creates critical boundary, contract, persistence, infra, auth/security, or hard-to-reverse structural failure. |
| `major` | Likely architecture regression, unstable public contract, new dependency violation, DTO/error leak, ownership split, or cross-module coupling that should not merge as-is. |
| `minor` | Structural issue with limited blast radius or missing boundary evidence that should be addressed or explicitly accepted. |
| `nit` | Optional architecture clarity note; must not block. |

## Process

1. Read the review target in architecture context.
   - changed files and imports,
   - public APIs, package exports, schemas, routes, commands, or data contracts,
   - nearby boundary patterns,
   - persistence and infrastructure access patterns,
   - relevant docs or ADRs when structural intent is documented.
   - `docs/ai/architecture-decision-memory.md` when active architecture memory exists for the affected boundary; treat template or stale memory as insufficient evidence, and route contradictions to `adr-review` or `application-boundary-architecture`.
   - Trace the same input through base and head code, contracts and callers. Where available, compare each side's model at its own revision. Check for unexpected moves in responsibility, dependencies, state ownership, public behavior or failure paths against explicit constraints. An omitted edge is not a prohibition.
   - For an adopted trace profile with `traceability-visualization` selected, use its `--changed` report on each side to locate cross-project consumers and structural checks. Examine deletions on the base and additions on the head. Follow the actual dependencies when scope or evidence is incomplete. A green unit check on each side does not establish interoperability.
   - Distinguish a violated requirement or decision from a stale guide or model. In the existing finding show the evidence, effect and correct repair target. Missing diagrams alone do not fail review, add a gate or replace direct inspection.
   - Test the declared category against observed responsibility, permission and compatibility at each affected caller. Keep the old decision in effect for unaffected scopes. Identify changed premises and new restrictions separately from implementation defects. A reviewer can supply these observations through `decision-impact.mjs --observations` when the optional trace profile is selected. Preserve counterexamples and unobserved callers in the current review even if a follow-up topic is opened.

2. Classify architecture impact.
   - no architecture impact,
   - architecture-preserving implementation change,
   - explicit architecture change,
   - implicit architecture change,
   - architecture violation,
   - insufficient architecture evidence.

3. Check boundary areas without duplicating the full boundary rule set.
   - Compare keeping the existing boundary with the proposed one on a concrete change. Identify consumers that gain isolation and those forced to migrate or maintain an extra interface. A compatibility adapter can protect a live client. A speculative extension point that leaks one implementation into every client can make the next change harder. Trace the actual dependency before recommending either.
   - Identify whether ownership, dependency direction, external I/O, DTO/error trust boundary, async lifetime, feature public API, usecase/repository/port/adapter/mapper, ID boundary, or guard rollout is affected.
   - If yes, check the finding against `application-boundary-architecture` or route that detailed review there.
   - If no, state why boundary mechanics were not needed.

4. Separate architecture review from related gates.
   - Domain meaning change -> `review-domain-impact`.
   - Durable architecture record needed -> `adr-review`.
   - Risky action such as dependency, infra, auth, secret, production, migration, or external effect -> `risk-gate`.
   - Unsupported correctness, readiness, reliability, security, performance, cost, or maintainability claim -> inline claim status; select `evidence-ledger` only for a closed formal-audit trigger.
   - Local implementation quality -> `review-ai-quality`.

5. Determine the gate status from the evidence and identify any required action.

## Output

Use the `review-router` report format. Summarize these working notes in one Additional required gates entry with the exact signal IDs. Report missing inputs under Missing evidence.

Actionable architecture findings follow `ask.review-finding@1.0.0` in `docs/review-finding-contract.md` and join the one impact-ordered review inventory.

```text
Architecture impact gate:
- Gate status: pass | pass_with_comments | fail | insufficient_evidence
- Evidence: checked target, supporting facts and any residual risk
- Actionable findings: shared fields, optional category `architecture`
- Architecture area:
- Boundary affected:
- Dependency direction:
- Public contract impact:
- Persistence / infrastructure impact:
- Boundary mechanics reviewed by application-boundary-architecture: yes | no | not needed
- ADR needed: yes | no | update | supersede

Routed signals:
- Application boundary:
- ADR:
- Architecture decision memory:
- Domain:
- Risk:
- Evidence:

Residual architecture risk:
- ...
```

## Exit criteria

- Architecture impact classification is explicit.
- Boundary mechanics are delegated to or checked against `application-boundary-architecture` when applicable.
- ADR need is detected without treating ADR recording as the architecture review itself.
- Active architecture decision memory is used only by evidence status and never replaces ADRs.
- Domain, risk, evidence, and local quality signals are routed instead of folded into this gate.
- Each actionable architecture issue uses the closed common finding fields and impact order.
- Final merge decision is left to `review-final-merge-gate`.

## Failure modes

| Failure | Correction |
|---|---|
| Hiding architecture findings in generic quality review | Route them to this gate and return a gate status. |
| Duplicating the full boundary rule set | Reference or invoke `application-boundary-architecture` for boundary mechanics. |
| Treating every architecture issue as an ADR | Use `adr-review` only when durable architecture memory is needed. |
| Adding layers by preference | Require evidence of boundary, ownership, dependency, lifecycle, or contract pressure. |
| Approving the PR directly | Report architecture gate status only. |
