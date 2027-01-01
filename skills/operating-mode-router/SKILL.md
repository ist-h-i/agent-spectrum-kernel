---
name: operating-mode-router
description: Select the operating mode before routing to delivery, adoption, observability, or operation workflows.
---

# Operating Mode Router

## Goal

Select the top-level operating mode before invoking a workflow router or skill.

This skill prevents ordinary delivery work from being polluted by adoption, metrics, or reporting routines. It routes first by operating layer, then delegates to the smallest relevant workflow inside that layer.

## Use when

- A non-trivial request may be delivery work, project rollout, workflow evaluation, adoption metrics, or periodic reporting.
- The user asks broadly and the correct layer is unclear.
- A task mentions introducing the skill set to a project, measuring skill effectiveness, measuring adoption, or weekly/monthly reporting.
- A tool or project overlay needs a stable first routing step before `skill-router`.

## Do not use when

- The request is a trivial localized edit that can stay in the kernel.
- The user explicitly names a relevant lower-level skill and there is no mode ambiguity or risk conflict.
- A delivery/quality task has already been routed into `skill-router` and no adoption, metrics, or operation signal appears.

## Inputs

- User request and task goal.
- Available repository context.
- Whether the request concerns a concrete development task, first-time rollout, retrospective evaluation, longitudinal adoption measurement, or recurring reporting.
- Known external, destructive, production, credential, or scheduling impact.

## Process

0. Preserve the three-plane boundary from `manifest.json.skill_planes`.
   - Control-plane routing selects or constrains work; it does not itself authorize execution- or knowledge-plane mutation.
   - Ordinary delivery stays in the execution and control planes.
   - Enter the knowledge plane only for an explicit durable-knowledge request or a material reusable-knowledge trigger with a destination, evidence boundary, owner, and stop condition.
   - Completing a task, review, report, or metric observation is not by itself a knowledge-write trigger.

1. Apply the active adapter capability gate before delegating.
   - Read the relevant active adapter state at `.agent-spectrum-kernel/claude-install-state.json` or `.agent-spectrum-kernel/codex-install-state.json` when present, and treat `selected_skills` as the available route set. `installed_skills` may include retained stale files and never authorizes routing.
   - Before selecting a Skill destination, verify that the destination exists in `selected_skills`.
   - If a required or explicitly requested destination is absent, emit an Execution Envelope with `stop_reason.status: capability_missing`, name the missing Skill, and recommend the profile or explicit closed `--skills` override that provides it. For knowledge, adoption, and observability destinations omitted by `daily`, recommend `organizational`.
   - Do not infer, reproduce, or continue the procedure of a missing Skill. Hold only dependent work until selection is verified. Omit missing optional aids. Explain the affected outcome, continue independent authorized work and describe how to check and approve a supported setup change. Never enable it automatically.
   - If no adapter state applies, use the capabilities exposed by the current environment. If availability cannot be established, report insufficient evidence instead of assuming the route exists.

2. Classify by the intended result, using repository facts and explicit constraints. For mixed requests, separate independent outcomes and respect dependencies. Do not repeat a resolved choice for explicit methods or fixed entries. A valuable optional comparison may be offered once with its concrete decision and cost. It grants no authority to start evaluation or alter configuration.

| Mode | Use when | Delegate to |
|---|---|---|
| `delivery_quality` | Implement, review, verify, refactor, investigate, document, decide, define requirements, compile work packages, apply relevant approved domain rules, run release-readiness checks, or hand off a concrete development task | `skill-router`; `review-router` when review |
| `adoption_bootstrap` | Introduce ASK or build or refresh its integrated project Wiki, models and Issue references | `project-adoption-pack-generation`; `repository-orientation`; `implementation-context-generation`; `review-context-generation` |
| `observability_metrics` | Compare instruction environments on bounded practical cases, recover that Eval, or evaluate skill effectiveness, routing quality, instruction maturity, adoption impact, full-layer capability growth or usage over time | `skill-effectiveness-evaluation`; `skill-adoption-metrics`; `engineering-capability-evaluation` |
| `operation_automation` | Run or plan a periodic cadence such as weekly/monthly summaries, scheduler setup, or team routine | External operation layer; manual routine; ChatGPT automation; GitHub Actions; cron |

3. Select the user-facing work mode.

| Work mode | Use when |
|---|---|
| `要件確認` | User intent, business meaning, success condition, or decision boundary must be clarified. |
| `実装準備` | A confirmed request needs packaging, verification planning, or scoped implementation preparation. |
| `実装` | The request asks to make a scoped change. |
| `レビュー` | The request asks to evaluate a PR, diff, design, generated output, or readiness. |
| `調査` | The request involves a bug, regression, uncertainty, or unknown root cause. |
| `ドキュメント整理` | The request asks to summarize, document, prepare a PR explanation, or hand off state. |
| `知識蓄積` | The request asks to preserve review findings, corrections, patterns, or rules for future work. |
| `運用整理` | The request asks for periodic reporting, scheduler setup, or external operation planning. |

User-facing route text should explain the work path in these terms. Skill names belong in `Internal route` for review and debugging.

4. Distinguish close signals.
   - Inspecting the current ASK routing rules or finding gaps in their design is `delivery_quality`. Evaluating an actual past choice is a one-task retrospective. ASK usage trends across tasks belong to adoption metrics.
   - A project report on requirements, ADRs, tests, product complexity, Issue history or contributions by feature is `delivery_quality` even across repositories. Use `skill-router` for traceability. Grouping records by week or month is a one-off query. Scheduling repeated reports also needs `operation_automation`. Reserve adoption metrics for the use of ASK itself.
   - A system walkthrough, architecture model, technical document or design comparison for a concrete project is `delivery_quality`, including on an unadopted project. Route by the requested result through `skill-router`. An explicit ASK rollout remains `adoption_bootstrap`. During rollout, delegate only requested, selected capabilities. An existing diagram alone triggers no workflow.
   - A test strategy meant to decide a project’s promises, responsibilities, work order or release scope is concrete `delivery_quality` design work: use `skill-router`, not adoption reporting or model-effectiveness evaluation.
   - Executable-spec method setup for a concrete project (test writing conventions, specification index, AI context retrieval, or verification selection): classify as `delivery_quality`, then route through `skill-router` to `spec-driven-development`, including for a new project. A method setup request alone does not request rollout of the ASK skill set or an adoption pack. If ASK rollout is also requested, keep that rollout in `adoption_bootstrap` and delegate only the requested method setup after checking its capability.
   - Route planning, running or recovering a bounded practical ASK/Skill/instruction-environment comparison to `skill-effectiveness-evaluation` practical mode, even across multiple cases. Ordinary application tests stay in delivery verification.
   - Route effectiveness of one completed task to the `skill-effectiveness-evaluation` retrospective.
   - Route ASK adoption or usage trends across completed tasks or periods to `skill-adoption-metrics`. Case count alone does not select this route.
   - Evidence-backed full-layer engineering capability or reusable intelligence maturity question: route to `engineering-capability-evaluation`.
   - Route ASK rollout and initial or renewed project-wide analysis for its Wiki, models and issues to `project-adoption-pack-generation`. Reading existing records and maintaining the affected slice during development stay in delivery.
   - Weekly/monthly cadence: classify as `operation_automation`, then use report templates or external scheduling outside the skill set.
   - Release candidate readiness: classify as `delivery_quality`, then route through `skill-router` to `release-readiness-gate`; release execution still requires `risk-gate`.
   - Requirement-to-Rule Loop work for a concrete repository task: keep requirement, packaging, and domain review in execution; enter `review-to-rule-compiler` or `domain-rule-ledger` only after the knowledge-promotion trigger is explicit and bounded.
   - Ordinary coding/review/investigation/refactor work: route to `skill-router`.

5. Apply risk overlay before action.
   - If the request includes destructive, irreversible, external, production, auth, secret, dependency, migration, billing, email, infra, or scheduler changes, run `risk-gate` before action.
   - Creating local templates or docs is not the same as enabling automation.

6. Keep mode boundaries explicit.
   - Do not invoke adoption or metrics workflows for normal development tasks unless the user asks for adoption or metrics.
   - Do not create weekly/monthly skills for reporting cadence.
   - Do not store raw prompts, secrets, customer data, or project-specific metrics in the generic repository.

7. Delegate to the selected layer.
   - For `delivery_quality`, continue with `skill-router`.
   - For `adoption_bootstrap`, produce or delegate to an adoption pack workflow.
   - For `observability_metrics`, choose one metrics/evaluation skill.
   - For `operation_automation`, produce a safe operation plan, report-template instruction, or approval request; do not silently schedule jobs.

## Output

Report results, material gaps, approvals and decisions in work terms. Keep the Routing Decision internal unless requested or required. Emit one shared `Execution Envelope` following `docs/execution-envelope-contract.md`. Do not emit a second copy of its route, evidence, stop, or next-action fields in this skill output.

Execution Envelope:
```json
{
  "schema_version": "1.0.0",
  "route": { "work_mode": "実装", "operating_mode": "delivery_quality", "user_facing": "...", "internal": { "primary": "skill-router" } },
  "evidence_status": { "checked": [], "missing": [] },
  "stop_reason": { "status": "none", "details": [], "human_decision_required": [], "stop_if": [] },
  "next_action": "..."
}
```

Routing Decision:
- Decisive signals:
- Reason for primary route:
- Reason for each secondary route:
- Intentionally skipped:
- Risk overlay:
- Uncertainty:

## Exit criteria

- Exactly one operating mode is selected.
- The selected mode delegates to the smallest relevant workflow or external operation path.
- Normal delivery work remains routed through `skill-router`.
- Adoption and metrics workflows are opt-in by request or clear task signal.
- A reporting cadence belongs to operations. A monthly breakdown of project records remains a delivery query.
- Risky external or scheduled operations are stopped for explicit approval.

## Failure modes

| Failure | Correction |
|---|---|
| Treating `skill-router` as the universal router for adoption and metrics | Use this mode router first, then delegate delivery/quality to `skill-router`. |
| Running metrics for every task | Emit or analyze metrics only when adoption metrics are enabled or requested. |
| Creating a weekly/monthly reporting skill | Keep cadence in the operation layer and use report templates or external automation. |
| Classifying `operating-mode-router` as operation automation | Classify it as mode routing / orchestration. |
| Hiding scheduling side effects | Route scheduler setup through `risk-gate` and require approval. |
