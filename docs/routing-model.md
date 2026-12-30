# Agent Spectrum Kernel Routing Model

Start with the [outcome you need](workflow-examples.md#choose-a-task). A local copy edit with no behavioral impact stays in the Kernel. For a resolved explicit request, combine available methods in dependency order within the stated limits. Fixed commands enter their primary contract directly. These shortcuts retain all required risk, review, verification and approval conditions.

For wording, choose by the intended output. A Japanese button label can need a reader check without a redesign. A verbatim copy requires no rewriting. For UI work select only the requested phases, including an actual rendered check when making a visual claim. See the [skill matrix](skill-matrix.md) and [ordinary request examples](npm-distribution.md#interfaces-and-japanese-writing). These supplements also apply inside fixed entries without restarting the router.

## When to refine a route

Select the outcome first. Resolve only uncertainty that would change the next decision. Keep the scope, revision, relevant evidence and outstanding decision with the work. Reuse the existing artifact or conversation. Resume at the first affected step.

| Request or new fact | Boundary |
|---|---|
| Inspect the current routing design | Investigate the sources. A retrospective needs an actual run. |
| Prepare instructions, approval owner undecided | Package settled work. Ask the owner only about the conflicting case. Transfer session state only for a continuation. |
| Diagnose a lost draft | Trace the failure. Reuse the reproduction for an authorized repair and verify retry and focus where affected. |
| Review only the UI | One scoped baseline and applicable gates. No whole-PR approval. |
| A public API change emerges during review | Recompute the additional gates from the union of signals. Preserve current independent results. Hold approval until evidence is sufficient. |

## Routing layers

When the choice is open, Agent Spectrum Kernel routes in two layers.

```text
operating-mode-router
  -> delivery_quality
      -> skill-router
      -> review-router when review

  -> adoption_bootstrap
      -> project-adoption-pack-generation
      -> repository-orientation
      -> implementation-context-generation
      -> review-context-generation

  -> observability_metrics
      -> skill-effectiveness-evaluation
      -> skill-adoption-metrics
      -> engineering-capability-evaluation

  -> operation_automation
      -> manual routine / ChatGPT automation / GitHub Actions / cron / team routine
```

Codex `minimal`, `implementation`, `investigation` and both adapters' `review` are fixed-entry profiles. Use the selected entry for a settled task, including verification and handoff. If a general request needs a missing router, report `capability_missing`. A new `daily` installation supports general delivery routing. To retain the ADR and knowledge skills in `review` while adding general routing or release readiness, propose `organizational` or an explicit compatible selection. Do not change the installation automatically. An explicit code-health audit supplies `code_health_review_requested` independently of any defects found.

`skills/operating-mode-router/SKILL.md` is the procedural source for top-level operating-mode routing. `skills/skill-router/SKILL.md` remains the procedural source for delivery/quality routing for concrete development work.

## Choose the result the reader needs

These are delivery tasks even in a project that has never adopted ASK. Use ordinary language in the request.

| Reader’s question | Selected capability |
|---|---|
| “What runs where?” / 「どこで何が動くの？」 | `architecture-modeling` for the system, its boundaries and responsible components |
| “Update the feature guide” / 「機能仕様書を更新して」 | `engineering-documentation-generation` for a durable explanation with references |
| “Show me this PR’s behavior” / 「同じ入力で設計案を比べたい」 | `code-visualization` for source-bound behavior or a separate proposed design preview |
| “Which tests depend on this ADR?” / 「なぜこの設計か。仕様を変えずに別の方式にできるか」 | `traceability-visualization` for the [decision path and change comparison](../skills/traceability-visualization/references/decision-guide.md), cross-repository matrix and evidence gaps |
| “Compare our acceptance scenarios” / 「仕様候補の違いを見せて」 | `spec-driven-development` for expected behavior and any separately verified observations |

For a decision, keep the original requirements or design conversation in charge. Use only the selected visual aids that clarify the choice. A PR review still follows `review-router`. A rollout enters `adoption_bootstrap` only when requested. Ordinary edits can use an existing current reference without invoking another skill.

The current `daily`, `organizational` and `full` profiles include modeling, documentation and traceability. An adapter refresh without `--profile` or `--skills` keeps the previous selection. The core installer similarly retains its previous `--skills` set. To adopt the expanded pack, check the current setup plan for the intended profile and explicitly apply that plan. Preserve a custom set with its closed `--skills` override. Stale installed files never grant access. An explicitly requested missing route reports `capability_missing` for that part. When an optional aid is missing, continue the primary task with source inspection, ordinary prose or a small table.

## Choosing when to offer more

Use the same evidence standard at every entry. Perform required authorized checks. Use a small aid directly when it improves understanding within scope. For an optional step that adds meaningful time, cost, scope or a human decision, explain the observed problem and what the extra work would decide. Usually offer one option when it becomes relevant. Skip unrelated, already requested or declined suggestions and keep working on independent tasks.

For example, a change to the last-seat label needs a label check. If two clients can both pass the seat check before either commits, establish the success limit and losing client’s response. Check the actual interleaving. A bounded model can reveal a missed order. If testing competing designs needs a separate environment, explain that cost before proposing the comparison. A user can request both methods or restrict the work to a comparison without authorizing an implementation.

In ordinary prose lead with results, important checks, uncertainty and decisions. For detail, trace the choices to requirements, code and tests. For diagnostics, separate what the records show was selected, loaded, run and verified. Leave missing evidence unknown. See [output ownership](execution-envelope-contract.md#emission-classes).

## Machine-Readable Routing Manifest

`manifest.json.routing` is a machine-readable defaults / validation mirror for routing vocabulary in this document, `AGENTS.md`, `skills/operating-mode-router/SKILL.md`, and `skills/skill-router/SKILL.md`. It is not the procedural routing source.

Responsibility split:

| Surface | Responsibility |
|---|---|
| `skills/operating-mode-router/SKILL.md` | Procedural source for top-level operating-mode routing. |
| `skills/skill-router/SKILL.md` | Procedural source for delivery/quality routing. |
| `manifest.json.routing` | Machine-readable defaults / validation mirror for route references, override checks, risk-gate surfaces, and adapter capability downgrade checks. |
| `docs/routing-model.md` | Human-readable routing model and explanation. |

It is for:

- default route selection,
- route-reference validation,
- route-override reason checks,
- risk-gate trigger visibility,
- unsupported adapter capability downgrade checks.

It is not for:

- replacing human-readable `SKILL.md` procedures,
- acting as a workflow engine,
- forcing one command path,
- blocking adjacent repository inspection,
- blocking read-only investigation or local verification,
- turning route mismatch into an automatic work blocker.

Route override remains allowed when the agent records the default route, selected route, and reason. A `risk-gate` selected inside a managed read-only review is an evaluation gate and does not authorize or perform the risky action. A true risky action still requires specific-action approval and cannot bypass it by route override.

## User-Facing Work Modes

Users do not need to know skill names to start work. The default surface is a small set of work intents; routers translate those intents into internal routes.

| User-facing intent | Example request | Selected work mode | Internal route family |
|---|---|---|---|
| 進める / proceed with this ticket or task | このチケットを進めて | 要件確認 / 実装準備 / 実装 | requirement, work package, implementation |
| レビューする / review a PR, diff, design, or output | このPRをレビューして | レビュー | review-router, mandatory baseline, and exact-signal additional gates |
| 調べる / investigate a bug, regression, or uncertainty | このバグを調べて | 調査 | doubt-driven-development and verification |
| 詰める / refine requirement, design, architecture, or decision | この設計を詰めて | 要件確認 / 設計 | requirement, design, architecture |
| 作業化する / convert to agent-ready work | Codexに渡せる形にして | 実装準備 | work-package |
| 整理する / document, summarize, or hand off | この状態を整理して | ドキュメント整理 | documentation, handoff |
| 活かす / preserve review findings or corrections | この指摘を次に活かして | 知識蓄積 | finding, ledger, documentation |

Default route output uses one shared Execution Envelope. The envelope separates user-facing work terms from internal routing. The JSON below illustrates the canonical payload; a managed ordinary boundary persists it as a runner-owned sidecar, while protected/handoff and explicit compatibility boundaries serialize it once:

Execution Envelope:
```json
{
  "schema_version": "1.0.0",
  "route": { "work_mode": "要件確認", "operating_mode": "delivery_quality", "user_facing": "要件とrepo根拠を確認する", "internal": { "primary": "requirement-grill" } },
  "evidence_status": { "checked": [], "missing": [] },
  "stop_reason": { "status": "none", "details": [], "human_decision_required": [], "stop_if": [] },
  "next_action": "create the implementation package"
}
```

The user-facing route should not require skill-name knowledge. Skill names remain visible in `route.internal` for review, debugging, and advanced usage. Chained skills append their domain artifact and update the existing envelope instead of reproducing its fields.

## Full-layer Engineering Intelligence

Full-layer intelligence is modeled as narrow lanes. Durable ledgers and memory files are evidence sources for selected workflows, not autonomous decision makers and not mandatory inputs for every task.

```text
Domain Intelligence:
  requirement-grill / domain-rule-ledger / review-domain-impact

Engineering Intelligence:
  engineering-pattern-ledger / controlled-implementation / implementation-context-generation

Verification Intelligence:
  verification-pattern-ledger / test-first-verification / review-automated-gate

Review Intelligence:
  review-finding-compiler / review-router / review gates / improvement-ledger

Documentation Intelligence:
  documentation-knowledge-compiler / review-context-generation / implementation-context-generation / adr-review / handoff-generation

Architecture Intelligence:
  architecture-decision-memory / application-boundary-architecture / adr-review / review-architecture-impact

Capability Intelligence:
  engineering-capability-evaluation / skill-effectiveness-evaluation / skill-adoption-metrics
```

Routing rules:

- Do not load every ledger for every task.
- Use ledgers only when they materially affect the selected workflow.
- Treat template, archived, stale, missing, or contradicted ledgers as missing or insufficient evidence for current constraints.
- Hypothesis entries can guide questions, not enforcement.
- Current task verification and review gates remain required even when ledger guidance exists.
- Project overlays and ADRs remain canonical for their own responsibilities; ledgers may reference or propose updates, not overwrite them.

## Requirement-to-Rule Loop

For business decision support and durable domain-rule learning, use explicit lanes instead of merging every step into implementation or review:

```text
Decision lane:
  next-best-change-finder
  -> requirement-grill
  -> human decision
  -> Requirement Contract

Compilation lane:
  Requirement Contract
  -> work-package-compiler
  -> agent task

Verification lane:
  Work Package + PR
  -> review-router -> one review-ai-quality baseline
  -> required additional gates, including review-domain-impact for a mapped domain change

Learning lane:
  review findings / human corrections
  -> review-to-rule-compiler
  -> domain-rule-ledger
  -> future requirement-grill / domain review
```

Routing rules:

- `next-best-change-finder` generates candidate changes, not implementation authorization.
- `requirement-grill` is decision support and must not convert unresolved business assumptions into tasks.
- `work-package-compiler` transforms a confirmed Requirement Contract into agent-ready task scope.
- `review-domain-impact` verifies changes against existing requirements, Work Packages, and confirmed or verified domain rules. Verified preservation alone does not select this gate. Report unresolved evidence gaps in the affected review.
- `review-to-rule-compiler` extracts and promotes domain rule candidates without auto-confirming them.
- `domain-rule-ledger` stores evidence-status-labeled rules with stale triggers and contradiction handling.

Claude Code adapters follow the same model:

- project-local `.claude/skills` and local hooks are adapter/runtime projection, not new core workflow logic,
- local observability is project-local by default,
- Pattern B `@claude review` GitHub Actions is an optional operation-layer PR-sharing adapter,
- external publication and workflow/secrets enablement remain risk-gated.

## Mode Definitions

| Mode | Purpose | Typical request | Route |
|---|---|---|---|
| `mode_routing` | Select the top-level operating layer | "Which workflow should this use?" | `operating-mode-router` |
| `delivery_quality` | Implement, review, verify, refactor, investigate, document, decide, or hand off a concrete development task | "Implement this", "Review this PR", "Investigate this bug" | `skill-router`; `review-router` for review |
| `adoption_bootstrap` | Introduce the skill set into a new repository, project, team, or client site | "Create an adoption pack", "Apply this skill set to this repo" | `project-adoption-pack-generation` and context-generation skills |
| `observability_metrics` | Evaluate workflow effectiveness, skill adoption, or reusable capability growth over time | "Was this skill selection effective?", "Measure adoption maturity", "Evaluate full-layer capability" | `skill-effectiveness-evaluation`; `skill-adoption-metrics`; `engineering-capability-evaluation` |
| `operation_automation` | Run or schedule recurring summaries and routines | "Summarize weekly", "Run monthly adoption report" | External operation layer and report templates |

## Manifest Groups

`manifest.json.skill_groups` mirrors the mode model without moving directories.

Required groups:

```text
mode_routing
delivery_quality
adoption_bootstrap
observability_metrics
operation_automation
```

`operation_automation` may be empty because scheduling is intentionally outside the generic skill set. It can be manual, ChatGPT automation, GitHub Actions, cron, or a team routine.

Some skills can belong to more than one group when their role is shared across delivery and adoption. Those exceptions must be listed in `manifest.json.allowed_multi_group_skills` and are validated by `scripts/validate-repo.mjs`.

## Responsibility Planes

Operating modes describe why work is happening; planes describe the stable responsibility of each Skill. `manifest.json.skill_planes` assigns every canonical Skill to exactly one plane.

| Plane | Responsibility | Mutation boundary |
|---|---|---|
| `execution` | Advance the current requirement, design, implementation, verification, review, release-readiness, documentation, or handoff task. | May change current-task artifacts inside the selected scope. |
| `knowledge` | Create, promote, refresh, contradict, archive, or consume durable reusable knowledge. | Requires an explicit lifecycle trigger, destination, evidence boundary, owner, and stop condition. |
| `control` | Select, constrain, observe, or validate workflows and claims. | Observation or routing alone never authorizes execution or knowledge mutation. |

Allowed cross-plane transitions are machine-readable in `manifest.json.routing.cross_plane_transitions`. Execution may consume approved knowledge only when applicability and freshness are evidenced. Execution never writes a ledger merely because work completed. Review blockers remain current-task blockers until resolved or separately tracked; a durable candidate cannot replace them. Control-plane observations require a separately authorized knowledge contract before they can mutate a durable artifact.

## Projection Packs

`manifest.json.projection_packs` defines adapter-neutral availability profiles without replacing existing `skill_groups` or operating modes:

| Pack | Planes | Intended use |
|---|---|---|
| `daily_delivery` | execution + control | Smaller ordinary delivery surface; durable knowledge lifecycle Skills are omitted. |
| `organizational_intelligence` | execution + knowledge + control | Optional full surface for explicitly authorized organizational knowledge work. |

Both packs keep `knowledge_write_policy: explicit_only`. Claude and Codex expose them as `daily` and `organizational` profiles. Existing profiles remain supported for compatibility.

## Adapter Capability Gate

With an active adapter, use its `selected_skills` for every required or optional destination. Neither `installed_skills` nor retained files grant access. Check runtime support separately. If an optional aid is absent, omit it and continue. Never reconstruct the missing procedure.

A required or explicitly requested gap stops the dependent work with `capability_missing`. Name the missing skill and supported remedy in the Envelope. For example, a standard `daily` user can fix and verify a recurring defect, but saving a reusable review lesson requires a selected knowledge capability. Explain what can finish now and what remains blocked. For knowledge, adoption or evaluation, [plan and check](adoption-setup.md) an `organizational` change, or use the installer’s closed `--skills` override to preserve custom choices. Apply only with explicit approval and verify selection before resuming. A managed run with a missing required gate cannot start. Independent work can proceed separately.

## Routing Rules

- Unresolved non-trivial development tasks route to `delivery_quality` and then to `skill-router`.
- First-time rollout tasks route to `adoption_bootstrap` and then to `project-adoption-pack-generation`.
- One-task retrospective questions route to `observability_metrics` and then to `skill-effectiveness-evaluation`.
- Explicit practical instruction-environment comparisons and their recovery use that Skill's practical Eval mode. Ordinary application tests remain delivery verification.
- Multi-task adoption measurement routes to `observability_metrics` and then to `skill-adoption-metrics`.
- Evidence-backed full-layer capability evaluation routes to `observability_metrics` and then to `engineering-capability-evaluation`.
- Weekly/monthly report generation is an operation cadence, not a separate delivery skill.
- Claude hook-first local observability records project-local summaries at task boundaries and remains separate from external publication.
- Scheduler setup, external notifications, publishing, deploys, and other external effects require `risk-gate` before action.

## Examples

```text
実装して
-> delivery_quality
-> skill-router
```

```text
このrepoにスキルセットを導入したい
-> adoption_bootstrap
-> project-adoption-pack-generation
```

```text
このSkill選択は良かったか
-> observability_metrics
-> skill-effectiveness-evaluation
```

```text
先月の採用メトリクスをまとめて
-> operation_automation for cadence
-> skill-adoption-metrics consumes the period data
-> report template shapes the output
```

## Non-Goals

- Do not physically reorganize `skills/` into group directories.
- Do not replace `skill-router`; narrow it to delivery/quality routing.
- Do not automatically run adoption or metrics workflows for ordinary development tasks.
- Do not select or update knowledge-plane Skills merely because their files are installed or a task completed.
- Do not create weekly/monthly reporting skills without a future explicit design.
- Do not add hidden telemetry or background metrics collection.
- Do not treat GitHub Actions as the default path for local work.
- Do not store raw prompts or publish metrics externally by default.
