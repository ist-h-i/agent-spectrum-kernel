---
name: architecture-modeling
description: Explain a system, map or refresh its architecture, compare proposed boundaries and trace responsibilities to specifications, code, and checks. システムの全体像や構成図、設計案の違いを根拠まで辿る。
---

# Architecture modeling

## Purpose

Start with the reader's question, target repository and revision (both sides for a change). Pick the smallest relevant scope. For a routine edit, follow a current link directly and inspect the actual code, contract and test. No model, report or additional gate is required.

## Process

1. Find the existing diagrams, accepted requirements and decisions. Identify the user and external systems (C1), then the applications and stores that execute or persist work (C2). Zoom into responsibilities (C3) only where the decision needs it. A library can be a partial view. Do not turn a directory, class or package into a runtime boundary by default.
2. Follow a representative input through the actual entry point, contract, owner, important alternative and consumer. Check the evidence behind every material assertion. Keep intended behavior, actual static implementation, proposed alternatives and observed executions separate. Explicitly identify missing proof or authority. Only explicit rules constrain dependencies.
3. Use the [model and CLI](references/model.md) for reusable structure, comparison or a freshness check. Reuse existing responsibilities and name new ones with `semantic-id/1`. The local tool uses the core files `scripts/semantic-id.mjs`, `schemas/architecture-model.schema.json`, `schemas/claim-evidence-status.schema.json` and `scripts/json-schema-validation.mjs`. It checks references and bytes, never infers responsibility or approves a decision.
4. Lead with purpose, a representative outcome and ownership. Show the relevant levels, labeled directions, affected paths, gaps, decision owner and next check. [Reading and design guide](references/views.md). Return business choices to the requirement owner and boundary choices to the design owner. Preserve current Spec, ADR, code and execution records as separate authorities.
5. Recheck the selected scope. If absent, stale, conflicting or unsupported, fall back to direct exploration for affected claims. Continue independent work. Missing optional capabilities never authorize invoking an unselected skill. Route an explicit unavailable request through the existing capability check.

## Output

An explanation can stay in the answer. Only persist when requested or allowed by an adopted project's policy. Reuse its locations and terminology. Generate views separately from authored material. Never send sources to a service, store secrets, customer data or raw prompts, or promote the index into knowledge or change a source of truth merely to make the view agree.
