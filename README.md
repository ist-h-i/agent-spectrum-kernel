# Agent Spectrum Kernel

**Build your own skills for Codex and Claude Code, and test whether they help.** Agent Spectrum Kernel (ASK) is a skill platform with built-in evaluations. Start with the included skills, register one of your own, or turn a missed bug into a test for the next version. You decide which changes to keep and which versions to share.

[Get started](#get-started) · [Browse the skills](https://github.com/ist-h-i/agent-spectrum-kernel/tree/main/skills) · [Example requests](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/workflow-examples.md#choose-a-task) · [日本語](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/README.ja.md)

## Start with the skills you need

A skill gives your agent a reusable way to tackle a task. Choose from 54 included skills. Once installed, the agent selects relevant skills from your request.

| Ask your agent | What the skills help you do |
| --- | --- |
| “Which decisions do we need before we start?” | [Clarify requirements](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/requirement-grill/SKILL.md), identify who can decide and split the work into implementable changes. |
| “Make checkout resilient to retries.” | Trace the order flow, reproduce duplicate submissions, implement the change and [verify the result](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/test-first-verification/SKILL.md). |
| “Review this PR for risk and unnecessary complexity.” | [Check the design, code and tests](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/review-router/SKILL.md) for missed cases, redundant abstractions and gaps in coverage. |
| “Can someone recover a draft after a failed save?” | [Inspect the running interface](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/ask-ui-review/SKILL.md), check keyboard access and verify that the draft survives. |
| “Where do our reviews keep falling short?” | Group recurring findings, propose a skill change and [compare its performance](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/skill-effectiveness-evaluation/SKILL.md) on selected tasks. |

[See how ASK selects skills](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/skill-matrix.md) or [register a skill you already use](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/cross-runtime-environment-loop.md#operator-interface).

## Turn a missed bug into a better skill

When a result disappoints you, describe what went wrong and ask for an improvement loop. Here’s an example from a code review.

> The form said “Approved” as soon as I submitted it. The review missed that. Update our review skill to check who actually approves a request. Compare the current and revised versions on this case, duplicate submissions and lost drafts. Show me what improved and what got worse before we adopt it.

1. **Propose a change.** The agent can revise an existing skill or draft a new one for your workflow. Keep the current version as the baseline.
2. **Run an evaluation.** Review the proposed tasks and conditions. Once you approve them, compare both skill sets with the same model, inputs and scoring rules. Check what each caught and missed.
3. **Choose a version.** If the new skill catches premature approval but misses duplicate submissions, keep the current version and try another revision. Review the results and the installation plan before adopting a change.

The improvement loop needs a configured evaluation environment and permission to run the model. Use the component workflow for custom skills. The npm Full workflow starts with bundled Codex skills.

### Version and share the skills that work

ASK tracks each skill’s versions and the configuration that used them. You can restore an earlier configuration or share a specific version.

> Prepare the revised review skill and its dependencies for export. Show me what the JSON file will include before writing it.

When importing, review the contents and register the skills you want as candidates. The receiving team decides which versions to activate.

[Choose evaluation tasks](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/evaluation-task-catalog.md) · [Run a supervised comparison](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/supervised-instruction-loop.md) · [Create, version and share skills](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/instruction-improvement-continuity.md#operator-procedure)

## Analyze project quality as you work

[Enable project history](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/traceability-visualization/references/work.md) once. As you ask for changes, the agent automatically updates the Wiki and links specifications to code and tests in the project model. It records open questions as **topics**, asks for human decisions when they matter and tracks what happened next. GitHub Issues link to related work.

Ask **“Visualize the model”** or **“Which high-priority changes still lack test evidence?”** Follow the map to the source, compare periods or explore contributions by feature and developer. The report follows your language unless you request another. Original records keep their wording.

In this fictional store, the policy reserves stock for 10 minutes while the code holds it for 15. The map highlights both sources so the team can decide which rule applies.

![English project map for Harbor with six connected areas, a stock reservation discrepancy and daily activity](https://raw.githubusercontent.com/ist-h-i/agent-spectrum-kernel/main/docs/images/model-map-en.png)

[Explore the four views](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/traceability-visualization/references/product-evidence.md) · [Example reports](https://github.com/ist-h-i/agent-spectrum-kernel/tree/main/docs/ai/reports/examples/) · [Optional local Codex metrics](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/codex-metrics-collector.md)

## Get started

This README describes the `main` branch. To try it with Node.js 24.x, run the following from the ASK checkout. Replace `/path/to/project` with your project path. For Claude Code use `--adapter claude-code`.

```sh
node scripts/ask-setup.mjs recommend --target /path/to/project --adapter codex
```

Choose `daily` for everyday development or `organizational` for evaluation and team improvement. [Review and apply the installation plan](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/adoption-setup.md#基本操作). To update an existing installation while keeping your skill selection, omit the profile and purpose.

For a published release, follow the [npm setup and migration guide](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/npm-distribution.md) for your version. Features on `main` may be newer than the published package.

[Codex](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/adapters/codex/README.md) · [Claude Code](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/adapters/claude-code/README.md) · [Upgrade from 1.x](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/docs/npm-release-2.0.0.md#upgrade-from-1x) · [Upgrade from 2.x](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/npm-distribution.md#upgrade-from-2x) · [Documentation](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/README.md) · [Changelog](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/CHANGELOG.md)
