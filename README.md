# Agent Spectrum Kernel

Agent Spectrum Kernel (ASK) lets you build and evaluate your own set of skills for Codex and Claude Code. Try a new skill alongside your existing instructions in a separate environment. See what improves and what regresses before you change the setup you use every day.

[Get started](#get-started) · [Choose a task](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/workflow-examples.md#choose-a-task) · [日本語](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/README.ja.md)

## Test your own skills with ASK

Suppose a review missed a form that showed “Approved” immediately after submission. You write a skill that checks the approval process. Can your agent catch this bug and still spot the problems it used to find?

1. **Save two configurations.** Record the instructions and skills you use today. Create a second version with your new skill added.
2. **Run the same tasks on both.** Include the approval bug and familiar cases such as duplicate submissions and lost drafts. Keep the model and scoring rules the same. Compare what each configuration caught and missed.
3. **Choose what to keep.** If the new version catches the approval bug but misses duplicate submissions, keep the current setup while you revise the skill. You can also restore the previous configuration after adopting a change.

[Add skills and restore a configuration](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/cross-runtime-environment-loop.md#operator-interface) · [Choose evaluation tasks](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/evaluation-task-catalog.md) · [Compare and adopt revisions](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/supervised-instruction-loop.md)

## Use the included skills as your project grows

Connect requirements and design decisions to code and tests as you work. The next person or agent can trace why a rule exists and what a change would affect. Ask in your own words without naming a skill.

| What you ask | How the included skills help |
| --- | --- |
| Where do we calculate order totals? | Record links between specifications, decisions, code and tests in a [project model](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/traceability-visualization/references/development-graph.md). Find the relevant code using [business terms](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/traceability-visualization/references/context-guide.md). |
| What would change if we calculated totals differently? | Trace [dependencies across the client and API](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/traceability-visualization/references/guide.md). Separate [requirements from design choices](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/traceability-visualization/references/decision-guide.md). |
| How can two people book the last seat? | Find the sequence that causes double booking in [a state model and the running code](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/engineering-experiments-ja.md). Repeat the same checks after the fix. |
| Make the address change form work on mobile. | If approval is required, label the button “Submit,” explain when the change takes effect nearby and show “Pending approval” afterward. Check which address the system uses before and after approval. |

**Find opportunities to improve.** Enable [local metrics](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/observability-runtime-contract.md) on a supported runner to review skill selection and verification attempts. If separate client and API checks missed an integration bug, link an integration test to the relevant rule in the project model and use the case in your next skill evaluation.

[Codex metrics setup](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/codex-metrics-collector.md) · [Example reports](https://github.com/ist-h-i/agent-spectrum-kernel/tree/main/docs/ai/reports/examples/) · [Trace a design decision to code and tests](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/architecture/README.md)

## Get started

Choose **daily** for everyday design, development, investigation, documentation, review and verification. Choose **organizational** to also retain lessons across tasks, evaluate skills or improve team workflows. For a narrower setup or an explicit selection, see the [Codex](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/adapters/codex/README.md) and [Claude Code](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/adapters/claude-code/README.md) options.

With Node.js 24.x, run these commands from the root of your project. Use a new workspace **outside** the project.

```sh
npm install @hiroshi.inoue/agent-spectrum-kernel@2.1.0
npx --no-install ask init --workspace ../my-ask
```

[Plan, check and approve the installation](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/npm-distribution.md#plan-and-apply-installation) before starting a session in your project. Installing the npm package alone leaves your agent’s instructions unchanged. ASK proposes `daily` for a new Codex or Claude Code installation. On updates, omit the profile and purpose to retain your selection.

**Upgrading from 1.x?** ASK now requires semantic IDs for model records and a new C4 schema. [Check the migration steps](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/docs/npm-release-2.0.0.md#upgrade-from-1x) before updating an existing project.

Upgrading from 2.0.0? [Review the new skills and setup steps for interfaces and Japanese writing](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/npm-distribution.md#interfaces-and-japanese-writing).

[Skill matrix](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/skill-matrix.md) · [Documentation](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/README.md) · [Changelog](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/CHANGELOG.md)
