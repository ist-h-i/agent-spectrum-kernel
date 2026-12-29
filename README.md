# Agent Spectrum Kernel

Agent Spectrum Kernel (ASK) helps coding agents choose how to investigate, implement and verify a change from your request and the project itself. Ask **“Fix the spinner that keeps running after a failed save.”** Look for the cause, the change, a check that reproduces the failure and any gaps. A button label change needs much less work.

[Choose a task and see what to ask](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/workflow-examples.md#choose-a-task) · [日本語](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/README.ja.md)

**Upgrading from 1.x?** ASK now requires semantic IDs for model records and a new C4 schema. [Check the migration steps](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/docs/npm-release-2.0.0.md#upgrade-from-1x) before updating an existing project.

## Get started

Choose **daily** for everyday design, development, investigation, documentation, review and verification. Choose **organizational** to also retain lessons across tasks, evaluate skills or improve team workflows. For a narrower setup or an explicit selection, see the [Codex](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/adapters/codex/README.md) and [Claude Code](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/adapters/claude-code/README.md) options.

With Node.js 24.x, run these commands from the root of your project. Use a new workspace **outside** the project.

```sh
npm install @hiroshi.inoue/agent-spectrum-kernel@2.1.0
npx --no-install ask init --workspace ../my-ask
```

[Plan, check and approve the installation](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/npm-distribution.md#plan-and-apply-installation) before starting a session in your project. Installing the npm package alone leaves your agent’s instructions unchanged. ASK proposes `daily` for a new Codex or Claude Code installation. On updates, omit the profile and purpose to retain your selection.

## Design an interface or write in Japanese

Ask “Build an approval form for mobile” or “Edit this Japanese email for a customer.” The workflow selects the relevant design, implementation, review and language guidance. No skill name is required. If you are upgrading from 2.0.0, [review the new skills and setup steps](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.1.0/docs/npm-distribution.md#interfaces-and-japanese-writing).

## Go further when it matters

New `daily` installations include `traceability-visualization`. Ask **“Which client and API checks depend on this decision?”** Ask **“Does the spec require this approach, and which decisions would an alternative reopen?”** to compare [decision paths and checks](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/traceability-visualization/references/decision-guide.md). The [cross-project example](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/traceability-visualization/references/guide.md) shows how to distinguish reused IDs, stale tests and missing integration evidence.

Choose the project scope once to [refresh the model graph during development](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/traceability-visualization/references/development-graph.md). Use the [registered vocabulary](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/skills/traceability-visualization/references/context-guide.md) to find relevant sources and checks.

If two customers can book the last seat, ask **“Compare the two designs. Check for conflicting reservations in a model and in the running code. Leave the implementation unchanged.”** You can select methods, combine them and limit the scope. The [worked architecture example](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/architecture/README.md) traces design decisions to code and tests. The [development examples](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/engineering-experiments-ja.md) include the last-seat checks and repeated performance measurements.

If reviews keep missing a failure, [compare a revised review skill](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/supervised-instruction-loop.md) on the same [evaluation tasks](https://github.com/ist-h-i/agent-spectrum-kernel/blob/main/docs/evaluation-task-catalog.md). Inspect what each version caught or missed. You decide which cases to run and whether to apply a change. [Example reports](https://github.com/ist-h-i/agent-spectrum-kernel/tree/main/docs/ai/reports/examples/)
